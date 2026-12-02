import { contextBridge, ipcRenderer } from "electron";
import type { AppEvent } from "../shared/contracts";
// No raw ipcRenderer, Node, shell or filesystem is exposed.
const allowed = new Set([
  "emergencyStop", "emergencyResume", "emergencyStatus", "diagnostics",
  "mobileShare", "mobileUnshare", "mobileReceiveArm", "mobileReceiveSave", "mobileReceiveDiscard",
  "meetingVoicePrompt", "meetingVoiceAnswer", "meetingVoiceCapture", "meetingVoiceCancel",
  "meetingArm", "meetingArmStatus", "meetingDisarm", "meetingFrame",
  "googleWorkspaceStatus", "googleWorkspaceConnect", "googleWorkspaceRun",
  "calendarStatus", "calendarConnect", "calendarDisconnect", "calendarUpcoming", "calendarAvailability", "calendarCreate", "meetingExport",
  "taskList", "taskAdd", "taskControl", "taskPauseAll", "taskPickDataset",
  "reminderList", "reminderAdd", "reminderCancel", "meetingTranscribe", "meetingSummary",
  "captureScreenshot", "screenRecordingLog",
  "saveRecording", "saveScreenshot", "alarmTest", "alarmStop",
  "modelSetup", "skillStatus", "voiceStatus", "platformCapabilities", "backupList", "backupCreate", "backupRestore", "memoryExport", "memoryImportPreview", "memoryImportApply", "memoryTidy", "updateCheck", "updateDownload", "updateInstall", "skillHealth", "skillInstallOffice", "resourceStatus",
  "importedSkillList", "importedSkillAdd", "importedSkillRemove",
  "skillPick",
  "skillProbe",
  "skillOutput",
  "wakeStart",
  "wakeStop",
  "testJan",
  "displays",
  "typingTargets",
  "selectTypingTarget",
  "typingTarget",
  "phoneStart",
  "phoneStop",
  "phoneStatus",
  "snapshot",
  "connectDevices",
  "usageReport", "pulse", "ghostSet", "contextMode", "approvals", "approvalDecide", "guardianLog", "miniToggle", "miniStatus", "miniOpenMain", "miniClose", "miniAsk", "macSetupStatus", "macSetupRequest", "macSetupFinish", "missionStatus", "handoffToPhone", "handoffTargets", "skillGalleryList", "skillGalleryInstall", "skillPackExport", "skillPackImport", "studioList", "studioHistory", "studioSave", "studioReveal", "studioOpen", "studioForget", "fileIndexBuild", "fileSearch", "usageClear", "inboxList", "inboxMark", "inboxClearRead", "inboxGmail", "monitorList", "deviceAccessStatus", "deviceAccessGrant", "deviceAccessRevoke", "monitorFromText", "monitorToggle", "monitorRemove",
  "connectPairStart",
  "connectPairCancel",
  "connectDevice",
  "homeLimits",
  "homeAlias",
  "homeRoutine",
  "homeSceneDelete",
  "reauthAnswer",
  "ownerPinStatus",
  "ownerPinSet",
  "ownerPinClear",
  "homeStatus",
  "homeConnect",
  "homeSimulator",
  "homeDisconnect",
  "homeAct",
  "contextList",
  "contextClear",
  "metrics",
  "saveSettings",
  "clearKeys",
  "resetSettings",
  "newChat",
  "deleteChat",
  "clearHistory",
  "exportChat",
  "chat",
  "stop",
  "transcribe",
  "dictate",
  "tts", "ttsStream",
  "ttsLocal",
  "testGroq",
  "addFolder",
  "removeFolder",
  "saveNote",
  "deleteNote",
  "action",
]);
contextBridge.exposeInMainWorld("abud", {
  call: async (method: string, input?: unknown) => {
    if (!allowed.has(method)) throw Error("Operasi tidak diizinkan");
    const r = await ipcRenderer.invoke("abud:call", method, input);
    if (!r.ok) throw Error(r.error);
    return r.value;
  },
  subscribe: (cb: (e: AppEvent) => void) => {
    const listener = (_: unknown, e: AppEvent) => cb(e);
    ipcRenderer.on("abud:event", listener);
    return () => ipcRenderer.removeListener("abud:event", listener);
  },
});
