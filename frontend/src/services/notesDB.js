
const DB_NAME = "SangeetalayaOfflineDB";
const DB_VERSION = 2;

let dbPromise = null;

// ------------------------------
// IndexedDB request helper
// ------------------------------
function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);

    request.onerror = () => {
      reject(request.error || new Error("IndexedDB request failed."));
    };
  });
}

// ------------------------------
// Transaction completion helper
// ------------------------------
function transactionToPromise(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();

    transaction.onerror = () => {
      reject(
        transaction.error || new Error("IndexedDB transaction failed.")
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error || new Error("IndexedDB transaction aborted.")
      );
    };
  });
}

// ------------------------------
// Open database
// ------------------------------
export function openNotesDB() {
  if (dbPromise) return dbPromise;

  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.reject(
      new Error("IndexedDB is not supported by this browser.")
    );
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      const transaction = event.target.transaction;

      // NOTES STORE
      let notesStore;

      if (!db.objectStoreNames.contains("notes")) {
        notesStore = db.createObjectStore("notes", {
          keyPath: "localId",
        });
      } else {
        notesStore = transaction.objectStore("notes");
      }

      if (!notesStore.indexNames.contains("userId")) {
        notesStore.createIndex("userId", "userId", {
          unique: false,
        });
      }

      if (!notesStore.indexNames.contains("serverId")) {
        notesStore.createIndex("serverId", "serverId", {
          unique: false,
        });
      }

      if (!notesStore.indexNames.contains("userUpdated")) {
        notesStore.createIndex(
          "userUpdated",
          ["userId", "localUpdatedAt"],
          { unique: false }
        );
      }

      if (!notesStore.indexNames.contains("userSyncStatus")) {
        notesStore.createIndex(
          "userSyncStatus",
          ["userId", "syncStatus"],
          { unique: false }
        );
      }

      // SYNC QUEUE STORE
      let queueStore;

      if (!db.objectStoreNames.contains("syncQueue")) {
        queueStore = db.createObjectStore("syncQueue", {
          keyPath: "operationId",
        });
      } else {
        queueStore = transaction.objectStore("syncQueue");
      }

      if (!queueStore.indexNames.contains("userCreated")) {
        queueStore.createIndex(
          "userCreated",
          ["userId", "createdAt"],
          { unique: false }
        );
      }

      if (!queueStore.indexNames.contains("userNote")) {
        queueStore.createIndex(
          "userNote",
          ["userId", "localId"],
          { unique: false }
        );
      }

      if (!queueStore.indexNames.contains("userStatus")) {
        queueStore.createIndex(
          "userStatus",
          ["userId", "status"],
          { unique: false }
        );
      }

      // SYNC CONFLICTS STORE
      let conflictsStore;

      if (!db.objectStoreNames.contains("syncConflicts")) {
        conflictsStore = db.createObjectStore("syncConflicts", {
          keyPath: "conflictId",
        });
      } else {
        conflictsStore = transaction.objectStore("syncConflicts");
      }

      if (!conflictsStore.indexNames.contains("userNote")) {
        conflictsStore.createIndex(
          "userNote",
          ["userId", "localId"],
          { unique: false }
        );
      }

      if (!conflictsStore.indexNames.contains("userResolution")) {
        conflictsStore.createIndex(
          "userResolution",
          ["userId", "resolution"],
          { unique: false }
        );
      }

      // SYNC LOCKS STORE
      if (!db.objectStoreNames.contains("syncLocks")) {
        db.createObjectStore("syncLocks", {
          keyPath: "userId",
        });
      }
    };

    request.onsuccess = () => {
      const db = request.result;

      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };

      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;

      reject(
        request.error || new Error("Unable to open offline database.")
      );
    };

    request.onblocked = () => {
      console.warn(
        "Database upgrade is blocked. Close other Sangeetalaya tabs and retry."
      );
    };
  });

  return dbPromise;
}

// ------------------------------
// Generic transaction helper
// ------------------------------
export async function withTransaction(
  storeNames,
  callback,
  mode = "readonly"
) {
  const db = await openNotesDB();

  return new Promise((resolve, reject) => {
    let result;
    let settled = false;

    const transaction = db.transaction(storeNames, mode);

    transaction.oncomplete = () => {
      if (settled) return;

      settled = true;
      resolve(result);
    };

    transaction.onerror = () => {
      if (settled) return;

      settled = true;

      reject(
        transaction.error || new Error("IndexedDB transaction failed.")
      );
    };

    transaction.onabort = () => {
      if (settled) return;

      settled = true;

      reject(
        transaction.error || new Error("IndexedDB transaction aborted.")
      );
    };

    try {
      const callbackResult = callback(transaction);

      Promise.resolve(callbackResult).then(
        (value) => {
          result = value;
        },
        (error) => {
          try {
            transaction.abort();
          } catch {
            // Transaction may already be inactive.
          }

          if (!settled) {
            settled = true;
            reject(error);
          }
        }
      );
    } catch (error) {
      try {
        transaction.abort();
      } catch {
        // Transaction may already be inactive.
      }

      if (!settled) {
        settled = true;
        reject(error);
      }
    }
  });
}

// ------------------------------
// NOTES
// ------------------------------
export async function getNote(localId) {
  return withTransaction(["notes"], (transaction) => {
    return requestToPromise(
      transaction.objectStore("notes").get(localId)
    );
  });
}

export async function getNotesByUser(userId) {
  if (!userId) {
    throw new Error("A user ID is required.");
  }

  const db = await openNotesDB();
  const transaction = db.transaction(["notes"], "readonly");
  const completion = transactionToPromise(transaction);

  const request = transaction
    .objectStore("notes")
    .index("userId")
    .getAll(userId);

  const [notes] = await Promise.all([
    requestToPromise(request),
    completion,
  ]);

  return notes.sort(
    (a, b) =>
      new Date(b.localUpdatedAt || 0) -
      new Date(a.localUpdatedAt || 0)
  );
}

export async function putNote(note) {
  if (!note || !note.localId || !note.userId) {
    throw new Error("A note must contain localId and userId.");
  }

  return withTransaction(
    ["notes"],
    (transaction) => {
      return requestToPromise(
        transaction.objectStore("notes").put(note)
      );
    },
    "readwrite"
  );
}

export async function deleteNoteRecord(localId) {
  if (!localId) {
    throw new Error("A local note ID is required.");
  }

  return withTransaction(
    ["notes"],
    (transaction) => {
      return requestToPromise(
        transaction.objectStore("notes").delete(localId)
      );
    },
    "readwrite"
  );
}

// ------------------------------
// SYNC QUEUE
// ------------------------------
export async function getQueueItemsByUser(userId) {
  if (!userId) {
    throw new Error("A user ID is required.");
  }

  const db = await openNotesDB();
  const transaction = db.transaction(["syncQueue"], "readonly");
  const completion = transactionToPromise(transaction);

  const request = transaction
    .objectStore("syncQueue")
    .index("userCreated")
    .getAll(
      IDBKeyRange.bound([userId, ""], [userId, "\uffff"])
    );

  const [items] = await Promise.all([
    requestToPromise(request),
    completion,
  ]);

  return items;
}

export async function putQueueItem(item) {
  if (!item || !item.operationId || !item.userId) {
    throw new Error(
      "A queue item must contain operationId and userId."
    );
  }

  return withTransaction(
    ["syncQueue"],
    (transaction) => {
      return requestToPromise(
        transaction.objectStore("syncQueue").put(item)
      );
    },
    "readwrite"
  );
}

export async function deleteQueueItem(operationId) {
  if (!operationId) {
    throw new Error("An operation ID is required.");
  }

  return withTransaction(
    ["syncQueue"],
    (transaction) => {
      return requestToPromise(
        transaction.objectStore("syncQueue").delete(operationId)
      );
    },
    "readwrite"
  );
}

// ------------------------------
// SYNC CONFLICTS
// ------------------------------
export async function getConflictsByUser(userId) {
  if (!userId) {
    throw new Error("A user ID is required.");
  }

  const db = await openNotesDB();
  const transaction = db.transaction(["syncConflicts"], "readonly");
  const completion = transactionToPromise(transaction);

  const request = transaction
    .objectStore("syncConflicts")
    .index("userResolution")
    .getAll(
      IDBKeyRange.bound([userId, ""], [userId, "\uffff"])
    );

  const [conflicts] = await Promise.all([
    requestToPromise(request),
    completion,
  ]);

  return conflicts;
}

export async function putConflict(conflict) {
  if (!conflict || !conflict.conflictId || !conflict.userId) {
    throw new Error(
      "A conflict must contain conflictId and userId."
    );
  }

  return withTransaction(
    ["syncConflicts"],
    (transaction) => {
      return requestToPromise(
        transaction.objectStore("syncConflicts").put(conflict)
      );
    },
    "readwrite"
  );
}

// ------------------------------
// SYNC LOCKS
// ------------------------------

/**
 * Atomically acquire a synchronization lease for one user.
 *
 * Returns true when acquired, false when another tab owns
 * an unexpired lease.
 */
export async function acquireSyncLock(
  userId,
  ownerId,
  leaseDuration = 30000
) {
  if (!userId || !ownerId) {
    throw new Error("User ID and owner ID are required.");
  }

  const db = await openNotesDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ["syncLocks"],
      "readwrite"
    );

    const store = transaction.objectStore("syncLocks");
    const request = store.get(userId);

    let acquired = false;

    request.onsuccess = () => {
      const currentLock = request.result;
      const now = Date.now();

      if (
        currentLock &&
        currentLock.ownerId !== ownerId &&
        currentLock.expiresAt > now
      ) {
        return;
      }

      store.put({
        userId,
        ownerId,
        expiresAt: now + leaseDuration,
      });

      acquired = true;
    };

    transaction.oncomplete = () => {
      resolve(acquired);
    };

    transaction.onerror = () => {
      reject(
        transaction.error ||
          new Error("Unable to acquire synchronization lock.")
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error ||
          new Error("Synchronization lock transaction aborted.")
      );
    };
  });
}

/**
 * Renew an existing lease.
 *
 * A tab cannot renew a lease owned by another tab.
 */
export async function renewSyncLock(
  userId,
  ownerId,
  leaseDuration = 30000
) {
  if (!userId || !ownerId) {
    throw new Error("User ID and owner ID are required.");
  }

  const db = await openNotesDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ["syncLocks"],
      "readwrite"
    );

    const store = transaction.objectStore("syncLocks");
    const request = store.get(userId);

    let renewed = false;

    request.onsuccess = () => {
      const currentLock = request.result;

      if (!currentLock || currentLock.ownerId !== ownerId) {
        return;
      }

      store.put({
        ...currentLock,
        expiresAt: Date.now() + leaseDuration,
      });

      renewed = true;
    };

    transaction.oncomplete = () => {
      resolve(renewed);
    };

    transaction.onerror = () => {
      reject(
        transaction.error ||
          new Error("Unable to renew synchronization lock.")
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error ||
          new Error("Synchronization lock renewal aborted.")
      );
    };
  });
}

/**
 * Release a lease only when the current tab owns it.
 */
export async function releaseSyncLock(userId, ownerId) {
  if (!userId || !ownerId) {
    throw new Error("User ID and owner ID are required.");
  }

  const db = await openNotesDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ["syncLocks"],
      "readwrite"
    );

    const store = transaction.objectStore("syncLocks");
    const request = store.get(userId);

    let released = false;

    request.onsuccess = () => {
      const currentLock = request.result;

      if (!currentLock || currentLock.ownerId !== ownerId) {
        return;
      }

      store.delete(userId);
      released = true;
    };

    transaction.oncomplete = () => {
      resolve(released);
    };

    transaction.onerror = () => {
      reject(
        transaction.error ||
          new Error("Unable to release synchronization lock.")
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error ||
          new Error("Synchronization lock release aborted.")
      );
    };
  });
}
