/**
 * CLI I/O Barrel Export
 * Configuration and project utilities
 */

export { 
  isTaskmasterEnabled, 
  setupTaskmaster, 
  getTaskmasterTasks,
  taskmasterConfigsExist,
  loadConfigWithDefaults,
  updateConfig
} from './config';
export { findProjectRoot } from './project';
export {
  generateSessionId,
  getCurrentSession,
  saveCurrentSession,
  clearCurrentSession,
  getSessionHistory,
  getLastSession,
  type SessionContext
} from './session-store';
export {
  detectTaskmasterVersion,
  isTaskmasterOutdated,
  getTaskmasterStatus,
  isTaskmasterAvailable,
  type TaskmasterStatus
} from './taskmaster';

export {
  getCurrentWorkItem,
  setCurrentWorkItem,
  clearCurrentWorkItem,
  type CurrentWorkItemContext
} from './work-item-store';
