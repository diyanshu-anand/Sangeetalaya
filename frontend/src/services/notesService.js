
import { openNotesDB } from "./notesDB";

import {
  generateLocalId,
  getCurrentUserId,
  getCurrentTimestamp,
  normalizeNote,
  validateNote,
} from "./notesUtils";

// ------------------------------
// Database transaction helper
// ------------------------------
function executeAtomic(storeNames, setup) {
  return openNotesDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        let transaction;
        let result;
        let failure = null;

        try {
          transaction = db.transaction(storeNames, "readwrite");
        } catch (error) {
          reject(error);
          return;
        }

        transaction.oncomplete = () => resolve(result);

        transaction.onerror = () => {
          reject(
            failure ||
              transaction.error ||
              new Error("Offline database operation failed.")
          );
        };

        transaction.onabort = () => {
          reject(
            failure ||
              transaction.error ||
              new Error("Offline database transaction aborted.")
          );
        };

        const abortWith = (error) => {
          failure = error;

          try {
            transaction.abort();
          } catch {
            reject(error);
          }
        };

        try {
          setup(transaction, {
            setResult: (value) => {
              result = value;
            },
            abortWith,
          });
        } catch (error) {
          abortWith(error);
        }
      })
  );
}

// ------------------------------
// Get account ID
// ------------------------------
function requireUserId() {
  const userId = getCurrentUserId();

  if (!userId) {
    throw new Error("Please log in to manage your notes.");
  }

  return userId;
}

// ------------------------------
// Queue payload
// ------------------------------
function createPayload(note) {
  return {
    title: note.title,
    content: note.content,
    sourceType: note.sourceType,
    course: note.course,
    liveClass: note.liveClass,
    lessonIndex: note.lessonIndex,
    videoTimestamp: note.videoTimestamp,
    isPinned: note.isPinned,
  };
}

function createQueueItem(userId, localId, operation, payload, revision) {
  return {
    operationId: generateLocalId(),
    userId,
    localId,
    operation,
    payload,
    baseRevision: revision ?? null,
    createdAt: getCurrentTimestamp(),
    attempts: 0,
    status: "PENDING",
    lastError: null,
  };
}

function requestError(request) {
  return request.error || new Error("IndexedDB request failed.");
}

// ------------------------------
// CREATE LOCAL NOTE
// ------------------------------
export async function createLocalNote(input = {}) {
  const userId = requireUserId();

  const normalized = normalizeNote(input);
  const errors = validateNote(normalized);

  if (errors.length) {
    throw new Error(errors.join(" "));
  }

  const localId = generateLocalId();

  const note = {
    localId,
    serverId: null,
    userId,
    ...normalized,
    serverRevision: null,
    syncStatus: "PENDING_CREATE",
    deletedAt: null,
  };

  const queueItem = createQueueItem(
    userId,
    localId,
    "CREATE",
    createPayload(note),
    null
  );

  return executeAtomic(["notes", "syncQueue"], (transaction, helpers) => {
    transaction.objectStore("notes").put(note);
    transaction.objectStore("syncQueue").put(queueItem);

    helpers.setResult(note);
  });
}

// ------------------------------
// GET ONE LOCAL NOTE
// ------------------------------
export async function getLocalNote(localId) {
  const userId = requireUserId();
  const db = await openNotesDB();

  const transaction = db.transaction(["notes"], "readonly");

  const note = await new Promise((resolve, reject) => {
    const request = transaction.objectStore("notes").get(localId);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(requestError(request));
  });

  if (!note || note.userId !== userId || note.deletedAt) {
    return null;
  }

  return note;
}

// ------------------------------
// GET ALL ACCOUNT NOTES
// ------------------------------
export async function getLocalNotes() {
  const userId = requireUserId();
  const db = await openNotesDB();

  const transaction = db.transaction(["notes"], "readonly");

  const notes = await new Promise((resolve, reject) => {
    const request = transaction
      .objectStore("notes")
      .index("userId")
      .getAll(userId);

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(requestError(request));
  });

  return notes
    .filter((note) => !note.deletedAt)
    .sort(
      (a, b) =>
        new Date(b.localUpdatedAt).getTime() -
        new Date(a.localUpdatedAt).getTime()
    );
}

// ------------------------------
// UPDATE LOCAL NOTE
// ------------------------------
export async function updateLocalNote(localId, updates = {}) {
  const userId = requireUserId();

  const allowedFields = [
    "title",
    "content",
    "sourceType",
    "course",
    "liveClass",
    "lessonIndex",
    "videoTimestamp",
    "isPinned",
  ];

  const safeUpdates = {};

  allowedFields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(updates, field)) {
      safeUpdates[field] = updates[field];
    }
  });

  return executeAtomic(
    ["notes", "syncQueue"],
    (transaction, helpers) => {
      const notesStore = transaction.objectStore("notes");
      const queueStore = transaction.objectStore("syncQueue");

      const noteRequest = notesStore.get(localId);

      noteRequest.onsuccess = () => {
        const existingNote = noteRequest.result;

        if (
          !existingNote ||
          existingNote.userId !== userId ||
          existingNote.deletedAt
        ) {
          helpers.abortWith(new Error("Note not found."));
          return;
        }

        const updatedNote = {
          ...existingNote,
          ...normalizeNote({
            ...existingNote,
            ...safeUpdates,
          }),
          localUpdatedAt: getCurrentTimestamp(),
        };

        const errors = validateNote(updatedNote);

        if (errors.length) {
          helpers.abortWith(new Error(errors.join(" ")));
          return;
        }

        const queueRequest = queueStore
          .index("userNote")
          .getAll([userId, localId]);

        queueRequest.onsuccess = () => {
          const queueItems = queueRequest.result || [];

          const deleteOperation = queueItems.find(
            (item) => item.operation === "DELETE"
          );

          if (deleteOperation) {
            helpers.abortWith(
              new Error("This note is pending deletion.")
            );
            return;
          }

          const createOperation = queueItems.find(
            (item) => item.operation === "CREATE"
          );

          const updateOperation = queueItems.find(
            (item) => item.operation === "UPDATE"
          );

          let queueItem;

          if (createOperation) {
            queueItem = {
              ...createOperation,
              payload: createPayload(updatedNote),
              status: "PENDING",
              lastError: null,
            };
            updatedNote.syncStatus = "PENDING_CREATE";
          } else {
            queueItem = updateOperation
              ? {
                  ...updateOperation,
                  payload: createPayload(updatedNote),
                  status: "PENDING",
                  lastError: null,
                }
              : createQueueItem(
                  userId,
                  localId,
                  "UPDATE",
                  createPayload(updatedNote),
                  existingNote.serverRevision
                );

            updatedNote.syncStatus = "PENDING_UPDATE";
          }

          notesStore.put(updatedNote);
          queueStore.put(queueItem);

          helpers.setResult(updatedNote);
        };

        queueRequest.onerror = () => {
          helpers.abortWith(requestError(queueRequest));
        };
      };

      noteRequest.onerror = () => {
        helpers.abortWith(requestError(noteRequest));
      };
    }
  );
}

// ------------------------------
// DELETE LOCAL NOTE
// ------------------------------
export async function deleteLocalNote(localId) {
  const userId = requireUserId();

  return executeAtomic(
    ["notes", "syncQueue"],
    (transaction, helpers) => {
      const notesStore = transaction.objectStore("notes");
      const queueStore = transaction.objectStore("syncQueue");

      const noteRequest = notesStore.get(localId);

      noteRequest.onsuccess = () => {
        const note = noteRequest.result;

        if (!note || note.userId !== userId) {
          helpers.abortWith(new Error("Note not found."));
          return;
        }

        const queueRequest = queueStore
          .index("userNote")
          .getAll([userId, localId]);

        queueRequest.onsuccess = () => {
          const queueItems = queueRequest.result || [];

          const createOperation = queueItems.find(
            (item) => item.operation === "CREATE"
          );

          // A note never synced to the server can be
          // removed locally without sending a DELETE.
          if (createOperation && !note.serverId) {
            queueItems.forEach((item) => {
              queueStore.delete(item.operationId);
            });

            notesStore.delete(localId);
            helpers.setResult({ deleted: true, localOnly: true });
            return;
          }

          const deleteOperation = queueItems.find(
            (item) => item.operation === "DELETE"
          );

          if (deleteOperation) {
            helpers.setResult({ deleted: true, pendingSync: true });
            return;
          }

          // Preserve the record until server deletion succeeds.
          const deletedNote = {
            ...note,
            deletedAt: getCurrentTimestamp(),
            localUpdatedAt: getCurrentTimestamp(),
            syncStatus: "PENDING_DELETE",
          };

          const queueItem = createQueueItem(
            userId,
            localId,
            "DELETE",
            {},
            note.serverRevision
          );

          // Replace any pending UPDATE operation.
          queueItems.forEach((item) => {
            queueStore.delete(item.operationId);
          });

          notesStore.put(deletedNote);
          queueStore.put(queueItem);

          helpers.setResult({ deleted: true, pendingSync: true });
        };

        queueRequest.onerror = () => {
          helpers.abortWith(requestError(queueRequest));
        };
      };

      noteRequest.onerror = () => {
        helpers.abortWith(requestError(noteRequest));
      };
    }
  );
}
