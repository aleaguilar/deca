// Mock vscode module for testing
export const workspace = {
  workspaceFolders: [],
  getConfiguration: jest.fn(() => ({
    get: jest.fn()
  })),
  createFileSystemWatcher: jest.fn()
};

export const window = {
  showInformationMessage: jest.fn(),
  showErrorMessage: jest.fn(),
  showWarningMessage: jest.fn(),
  createOutputChannel: jest.fn(() => ({
    appendLine: jest.fn(),
    show: jest.fn(),
    clear: jest.fn()
  })),
  withProgress: jest.fn((options, task) => task({ report: jest.fn() }))
};

export const commands = {
  registerCommand: jest.fn(),
  executeCommand: jest.fn()
};

export const env = {
  clipboard: {
    writeText: jest.fn()
  }
};

export const Uri = {
  file: (path: string) => ({ fsPath: path })
};

export const ProgressLocation = {
  Notification: 1
};

export const ExtensionContext = {};
