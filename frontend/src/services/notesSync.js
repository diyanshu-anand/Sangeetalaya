import {
  getNote,
  putNote,
  deleteNoteRecord,
  getQueueItemsByUser,
  putQueueItem,
  deleteQueueItem,
  putConflict,
} from "./notesDB";

import {
  getCurrentUserId,
  getCurrentTimestamp,
} from "./notesUtils";

const API_BASE_URL =
  process.env.REACT_APP_API_URL || "http://localhost:5000";

const NOTES_API = `${API_BASE_URL}/api/notes`;

const RETRY_DELAYS = [
  0,
  5000,
  15000,
  30000,
  60000,
  120000,
  180000,
  240000,
  300000,
];

let syncing = false;
let autoSyncStarted = false;
let retryTimer = null;

let onlineHandler = null;
let visibilityHandler = null;

// ------------------------------
// Utility functions
// ------------------------------
function getToken() {
  return localStorage.getItem("token");
}

function getRetryDelay(attempts) {
  const index = Math.min(attempts, RETRY_DELAYS.length - 1);
  return RETRY_DELAYS[index];
}

async function readResponse(response) {
  const text = await response.text();

  if (!text) return {};

  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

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

function getServerNote(data) {
  return data?.note || data?.data?.note || null;
}

function getServerId(serverNote) {
  return serverNote?._id || serverNote?.id || null;
}

function getServerRevision(serverNote) {
  return serverNote?.revision ?? null;
}

function makeRequestHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

// ------------------------------
// Retry scheduling
// ------------------------------
function scheduleRetry(delay) {
  if (retryTimer) {
    clearTimeout(retryTimer);
  }

  retryTimer = setTimeout(() => {
    retryTimer = null;
    syncNow();
  }, delay);
}

// ------------------------------
// Queue status updates
// ------------------------------
async function updateQueueItem(item, updates) {
  await putQueueItem({
    ...item,
    ...updates,
  });
}

// ------------------------------
// Save server version after success
// ------------------------------
async function completeCreateOrUpdate(
  item,
  serverNote,
  userId
) {
  const note = await getNote(item.localId);

  if (!note || note.userId !== userId) {
    await deleteQueueItem(item.operationId);
    return;
  }

  const serverId = getServerId(serverNote);

  if (!serverId) {
    throw new Error("Server response did not contain a note ID.");
  }

  const revision = getServerRevision(serverNote);

  if (revision === null) {
    throw new Error("Server response did not contain a revision.");
  }

  const latestTimestamp = note.localUpdatedAt;
  const requestTimestamp = item._requestTimestamp;

  const hasNewerLocalChanges =
    requestTimestamp &&
    latestTimestamp !== requestTimestamp;

  const updatedNote = {
    ...note,
    serverId,
    serverRevision: revision,
  };

  if (hasNewerLocalChanges) {
    // A local edit occurred while the request was in flight.
    // Preserve it and turn the existing queue item into UPDATE.
    updatedNote.syncStatus = "PENDING_UPDATE";

    await putNote(updatedNote);

    await putQueueItem({
      ...item,
      operation: "UPDATE",
      payload: createPayload(updatedNote),
      baseRevision: revision,
      attempts: 0,
      status: "PENDING",
      lastError: null,
      createdAt: getCurrentTimestamp(),
      _requestTimestamp: undefined,
    });

    return;
  }

  updatedNote.syncStatus = "SYNCED";

  await putNote(updatedNote);
  await deleteQueueItem(item.operationId);
}

// ------------------------------
// Handle revision conflicts
// ------------------------------
async function handleConflict(item, response, userId) {
  const data = await readResponse(response);

  const localNote = await getNote(item.localId);

  const serverNote =
    data?.note ||
    data?.serverNote ||
    data?.currentNote ||
    null;

  const conflictId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `conflict-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  await putConflict({
    conflictId,
    userId,
    localId: item.localId,
    localVersion: localNote
      ? { ...localNote }
      : item.payload,
    serverVersion: serverNote,
    detectedAt: getCurrentTimestamp(),
    resolution: "PENDING",
    resolvedAt: null,
  });

  if (localNote) {
    await putNote({
      ...localNote,
      syncStatus: "CONFLICT",
    });
  }

  await updateQueueItem(item, {
    status: "FAILED",
    lastError: "Revision conflict. Manual resolution required.",
  });
}

// ------------------------------
// Process one queue operation
// ------------------------------
async function processQueueItem(item, userId, token) {
  const note = await getNote(item.localId);

  if (!note || note.userId !== userId) {
    // Do not send another user's data.
    await deleteQueueItem(item.operationId);
    return { status: "completed" };
  }

  const requestTimestamp = note.localUpdatedAt;

  await updateQueueItem(item, {
    status: "PROCESSING",
    lastError: null,
  });

  let response;

  try {
    const headers = makeRequestHeaders(token);

    if (item.operation === "CREATE") {
      response = await fetch(NOTES_API, {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...item.payload,
          clientNoteId: item.localId,
        }),
      });
    } else if (item.operation === "UPDATE") {
      if (!note.serverId) {
        throw new Error("Cannot update a note without a server ID.");
      }

      response = await fetch(
        `${NOTES_API}/${encodeURIComponent(note.serverId)}`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            ...item.payload,
            expectedRevision: item.baseRevision,
          }),
        }
      );
    } else if (item.operation === "DELETE") {
      if (!note.serverId) {
        await deleteQueueItem(item.operationId);
        return { status: "completed" };
      }

      response = await fetch(
        `${NOTES_API}/${encodeURIComponent(note.serverId)}`,
        {
          method: "DELETE",
          headers,
          body: JSON.stringify({
            expectedRevision: item.baseRevision,
          }),
        }
      );
    } else {
      throw new Error(`Unsupported operation: ${item.operation}`);
    }

    if (response.status === 401) {
      await updateQueueItem(item, {
        status: "PENDING",
        lastError: "Authentication required. Please log in again.",
      });

      return { status: "auth-required" };
    }

    if (response.status === 409) {
      await handleConflict(item, response, userId);
      return { status: "conflict" };
    }

    if (response.status === 400 || response.status === 422) {
      const data = await readResponse(response);

      await updateQueueItem(item, {
        status: "FAILED",
        attempts: (item.attempts || 0) + 1,
        lastError:
          data?.error ||
          data?.message ||
          "The server rejected this note.",
      });

      if (note.syncStatus !== "PENDING_DELETE") {
        await putNote({
          ...note,
          syncStatus: "SYNC_ERROR",
        });
      }

      return { status: "failed" };
    }

    if (!response.ok) {
      throw new Error(`Server returned HTTP ${response.status}.`);
    }

    if (item.operation === "DELETE") {
      // Only remove the local tombstone after server confirmation.
      const latestNote = await getNote(item.localId);

      if (
        latestNote &&
        latestNote.userId === userId &&
        latestNote.deletedAt
      ) {
        await deleteNoteRecord(item.localId);
      }

      await deleteQueueItem(item.operationId);

      return { status: "completed" };
    }

    const data = await readResponse(response);
    const serverNote = getServerNote(data);

    if (!serverNote) {
      throw new Error("The server returned an invalid note response.");
    }

    // Preserve local edits made while this request was running.
    const latestNote = await getNote(item.localId);

    if (!latestNote || latestNote.userId !== userId) {
      await deleteQueueItem(item.operationId);
      return { status: "completed" };
    }

    await completeCreateOrUpdate(
      {
        ...item,
        _requestTimestamp: requestTimestamp,
      },
      serverNote,
      userId
    );

    return { status: "completed" };
  } catch (error) {
    const attempts = (item.attempts || 0) + 1;

    await updateQueueItem(item, {
      status: "PENDING",
      attempts,
      lastError: error.message || "Network synchronization failed.",
    });

    return {
      status: "retry",
      delay: getRetryDelay(attempts),
    };
  }
}

// ------------------------------
// Main synchronization function
// ------------------------------
async function performSync(userId) {
  const token = getToken();

  if (!token) {
    return {
      status: "auth-required",
      synced: 0,
    };
  }

  let synced = 0;
  let nextRetryDelay = null;

  const queueItems = await getQueueItemsByUser(userId);

  // Old PROCESSING operations are retried after a page reload.
  const pendingItems = queueItems
    .filter(
      (item) =>
        item.status === "PENDING" ||
        item.status === "PROCESSING"
    )
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() -
        new Date(b.createdAt).getTime()
    );

  for (const item of pendingItems) {
    // Do not continue using a token after an account switch.
    if (getCurrentUserId() !== userId) {
      return {
        status: "account-changed",
        synced,
      };
    }

    if (!getToken()) {
      return {
        status: "auth-required",
        synced,
      };
    }

    const result = await processQueueItem(item, userId, token);

    if (result.status === "completed") {
      synced += 1;
      continue;
    }

    if (result.status === "auth-required") {
      return {
        status: "auth-required",
        synced,
      };
    }

    if (result.status === "conflict" || result.status === "failed") {
      continue;
    }

    if (result.status === "retry") {
      nextRetryDelay = result.delay;
      break;
    }
  }

  if (nextRetryDelay !== null) {
    scheduleRetry(nextRetryDelay);
  }

  return {
    status: "finished",
    synced,
    retryScheduled: nextRetryDelay !== null,
  };
}

// ------------------------------
// Public manual sync function
// ------------------------------
export async function syncNow() {
  if (syncing) {
    return {
      status: "already-running",
      synced: 0,
    };
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return {
      status: "offline",
      synced: 0,
    };
  }

  const userId = getCurrentUserId();

  if (!userId) {
    return {
      status: "auth-required",
      synced: 0,
    };
  }

  syncing = true;

  try {
    // Use the browser lock API where available to avoid
    // simultaneous synchronization across multiple tabs.
    if (navigator.locks?.request) {
      return await navigator.locks.request(
        `sangeetalaya-notes-sync-${userId}`,
        () => performSync(userId)
      );
    }

    // Fallback: prevents overlapping runs in this tab.
    return await performSync(userId);
  } catch (error) {
    console.error("Notes synchronization failed:", error);

    return {
      status: "error",
      synced: 0,
      error: error.message,
    };
  } finally {
    syncing = false;
  }
}

// ------------------------------
// Automatic synchronization
// ------------------------------
export function startAutoSync() {
  if (autoSyncStarted || typeof window === "undefined") {
    return;
  }

  autoSyncStarted = true;

  onlineHandler = () => {
    syncNow();
  };

  visibilityHandler = () => {
    if (document.visibilityState === "visible") {
      syncNow();
    }
  };

  window.addEventListener("online", onlineHandler);

  document.addEventListener(
    "visibilitychange",
    visibilityHandler
  );

  // Attempt synchronization on startup.
  syncNow();
}

export function stopAutoSync() {
  if (typeof window === "undefined") return;

  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }

  if (onlineHandler) {
    window.removeEventListener("online", onlineHandler);
    onlineHandler = null;
  }

  if (visibilityHandler) {
    document.removeEventListener(
      "visibilitychange",
      visibilityHandler
    );
    visibilityHandler = null;
  }

  autoSyncStarted = false;
}