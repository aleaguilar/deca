/**
 * Security Regression Tests
 * 
 * Ensures previously fixed vulnerabilities do not regress.
 * These tests verify that:
 * 1. Command injection fixes remain in place
 * 2. eval()/Function usage is properly handled
 * 3. XSS prevention remains active
 * 4. SQL injection patterns are detected
 * 5. Audit rules catch known vulnerabilities
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { DecaAudit } from '../audit';

// Test fixtures directory
const FIXTURES_DIR = path.join(__dirname, 'fixtures', 'security');

// Use OS temp directory to avoid __tests__/** exclusion in audit rules
const TEMP_BASE = os.tmpdir();

describe('Security Regression Tests', () => {
  
  describe('Command Injection Prevention', () => {
    
    test('spawnSync is used instead of execSync for user input', () => {
      // Read core files and verify no execSync with string interpolation
      const coreFiles = [
        'DecaEngine.ts',
        'cli.ts',
        'ToolIntegration.ts',
      ];
      
      for (const file of coreFiles) {
        const filePath = path.join(__dirname, '..', file);
        if (fs.existsSync(filePath)) {
          const content = fs.readFileSync(filePath, 'utf-8');
          
          // Should not have execSync with template literals (vulnerable pattern)
          const vulnerablePattern = /execSync\s*\(\s*`[^`]*\$\{/g;
          const matches = content.match(vulnerablePattern);
          
          expect(matches).toBeNull();
        }
      }
    });
    
    test('git commands use spawnSync with array arguments', () => {
      const gitUtilsPath = path.join(__dirname, '..', 'utils', 'git.ts');
      if (fs.existsSync(gitUtilsPath)) {
        const content = fs.readFileSync(gitUtilsPath, 'utf-8');
        
        // Should use spawnSync
        expect(content).toContain('spawnSync');
        
        // Should not have execSync
        expect(content).not.toMatch(/execSync\s*\(/);
      }
    });
  });
  
  describe('Eval/Function Constructor Prevention', () => {
    
    test('no eval() usage in production code', () => {
      const srcDir = path.join(__dirname, '..');
      const files = getAllTsFiles(srcDir);
      
      for (const file of files) {
        // Skip test files and audit rules (which detect these patterns)
        if (file.includes('.test.') || file.includes('audit/rules')) continue;
        
        const content = fs.readFileSync(file, 'utf-8');
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          
          // Skip comments
          if (line.trim().startsWith('//') || line.trim().startsWith('*')) continue;
          
          // Look for actual eval() calls (not in strings or as part of warning messages)
          // Match: eval( but NOT inside a string like `eval()` or "eval()"
          const evalCallPattern = /\beval\s*\(/g;
          let match;
          while ((match = evalCallPattern.exec(line)) !== null) {
            const beforeMatch = line.slice(0, match.index);
            
            // Skip if it appears to be inside a string (warning message, etc.)
            // Count unescaped quotes before the match
            const singleQuotes = (beforeMatch.match(/(?<!\\)'/g) || []).length;
            const doubleQuotes = (beforeMatch.match(/(?<!\\)"/g) || []).length;
            const backticks = (beforeMatch.match(/(?<!\\)`/g) || []).length;
            
            // If odd number of quotes, we're inside a string
            const insideString = (singleQuotes % 2 === 1) || 
                                  (doubleQuotes % 2 === 1) || 
                                  (backticks % 2 === 1);
            
            if (!insideString) {
              throw new Error(`Found eval() usage in ${file}:${i + 1}: ${line.trim()}`);
            }
          }
        }
      }
    });
    
    test('no new Function() usage in production code', () => {
      const srcDir = path.join(__dirname, '..');
      const files = getAllTsFiles(srcDir);
      
      for (const file of files) {
        if (file.includes('.test.') || file.includes('audit/rules')) continue;
        
        const content = fs.readFileSync(file, 'utf-8');
        
        // Should not have new Function() calls
        const functionPattern = /new\s+Function\s*\(/g;
        let match;
        while ((match = functionPattern.exec(content)) !== null) {
          const lineStart = content.lastIndexOf('\n', match.index) + 1;
          const line = content.slice(lineStart, content.indexOf('\n', match.index));
          
          if (!line.trim().startsWith('//') && !line.trim().startsWith('*')) {
            throw new Error(`Found new Function() usage in ${file}: ${line.trim()}`);
          }
        }
      }
    });
  });
  
  describe('XSS Prevention', () => {
    
    test('innerHTML usage has escapeHtml protection', () => {
      const filesToCheck = [
        path.join(__dirname, '..', '..', '..', 'scripts', 'deca-workflows.ts'),
        path.join(__dirname, '..', 'extension.ts'),
      ];
      
      for (const file of filesToCheck) {
        if (fs.existsSync(file)) {
          const content = fs.readFileSync(file, 'utf-8');
          
          // If file uses innerHTML, it should also have escapeHtml
          if (content.includes('innerHTML')) {
            expect(content).toContain('escapeHtml');
          }
        }
      }
    });
  });
  
  describe('Audit Rules Detection', () => {
    
    test('SQL injection patterns are detected', async () => {
      const vulnerableCode = `
        const query = "SELECT * FROM users WHERE id = " + userId;
        db.query(query);
      `;
      
      // Use OS temp dir to avoid __tests__/** exclusion in audit rules
      const tempDir = fs.mkdtempSync(path.join(TEMP_BASE, 'deca-test-sql-'));
      const testFile = path.join(tempDir, 'vulnerable.ts');
      fs.writeFileSync(testFile, vulnerableCode);
      
      try {
        const audit = new DecaAudit(tempDir);
        const report = await audit.run();
        
        // Should detect SQL injection
        const sqlFindings = report.findings.filter(f => 
          f.rule.includes('sql') || f.rule.includes('SQL')
        );
        
        expect(sqlFindings.length).toBeGreaterThan(0);
      } finally {
        fs.rmSync(tempDir, { recursive: true });
      }
    });
    
    test('command injection patterns are detected', async () => {
      const vulnerableCode = `
        import { execSync } from 'child_process';
        const result = execSync(\`ls \${userInput}\`);
      `;
      
      // Use OS temp dir to avoid __tests__/** exclusion in audit rules
      const tempDir = fs.mkdtempSync(path.join(TEMP_BASE, 'deca-test-cmd-'));
      const testFile = path.join(tempDir, 'vulnerable.ts');
      fs.writeFileSync(testFile, vulnerableCode);
      
      try {
        const audit = new DecaAudit(tempDir);
        const report = await audit.run();
        
        // Should detect command injection
        const cmdFindings = report.findings.filter(f => 
          f.rule.includes('injection') || f.rule.includes('exec')
        );
        
        expect(cmdFindings.length).toBeGreaterThan(0);
      } finally {
        fs.rmSync(tempDir, { recursive: true });
      }
    });
    
    test('CORS wildcard is detected', async () => {
      const vulnerableCode = `
        import cors from 'cors';
        app.use(cors({ origin: '*' }));
      `;
      
      // Use OS temp dir to avoid __tests__/** exclusion in audit rules
      const tempDir = fs.mkdtempSync(path.join(TEMP_BASE, 'deca-test-cors-'));
      const testFile = path.join(tempDir, 'server.ts');
      fs.writeFileSync(testFile, vulnerableCode);
      
      try {
        const audit = new DecaAudit(tempDir);
        const report = await audit.run();
        
        // Should detect CORS wildcard
        const corsFindings = report.findings.filter(f => 
          f.rule.includes('cors') || f.message?.toLowerCase().includes('cors')
        );
        
        expect(corsFindings.length).toBeGreaterThan(0);
      } finally {
        fs.rmSync(tempDir, { recursive: true });
      }
    });
    
    test('hardcoded credentials are detected', async () => {
      const vulnerableCode = `
        const dbConfig = {
          host: 'localhost',
          password: 'mysecretpassword123'
        };
      `;
      
      // Use OS temp dir to avoid __tests__/** exclusion in audit rules
      const tempDir = fs.mkdtempSync(path.join(TEMP_BASE, 'deca-test-creds-'));
      const testFile = path.join(tempDir, 'config.ts');
      fs.writeFileSync(testFile, vulnerableCode);
      
      try {
        const audit = new DecaAudit(tempDir);
        const report = await audit.run();
        
        // Should detect hardcoded credentials
        const credFindings = report.findings.filter(f => 
          f.rule.includes('credential') || 
          f.rule.includes('password') ||
          f.message?.toLowerCase().includes('password')
        );
        
        expect(credFindings.length).toBeGreaterThan(0);
      } finally {
        fs.rmSync(tempDir, { recursive: true });
      }
    });
  });
  
  describe('Risk Scoring', () => {
    
    test('critical findings increase risk score significantly', async () => {
      const vulnerableCode = `
        const query = "SELECT * FROM users WHERE id = " + userId;
        const result = execSync(\`rm -rf \${userInput}\`);
        const password = 'hardcoded123';
      `;
      
      // Use OS temp dir to avoid __tests__/** exclusion in audit rules
      const tempDir = fs.mkdtempSync(path.join(TEMP_BASE, 'deca-test-risk-'));
      const testFile = path.join(tempDir, 'vulnerable.ts');
      fs.writeFileSync(testFile, vulnerableCode);
      
      try {
        const audit = new DecaAudit(tempDir);
        const report = await audit.run();
        
        // Risk score should be elevated
        expect(report.summary.riskScore).toBeGreaterThan(0);
        
        // With multiple critical issues, should be high or critical
        if (report.summary.critical > 2) {
          expect(['high', 'critical']).toContain(report.summary.riskLevel);
        }
      } finally {
        fs.rmSync(tempDir, { recursive: true });
      }
    });
    
    test('clean code has low risk score', async () => {
      const safeCode = `
        import { spawnSync } from 'child_process';
        
        function runCommand(cmd: string, args: string[]) {
          return spawnSync(cmd, args);
        }
        
        const password = process.env.DB_PASSWORD;
      `;
      
      // Use OS temp dir to avoid __tests__/** exclusion in audit rules
      const tempDir = fs.mkdtempSync(path.join(TEMP_BASE, 'deca-test-safe-'));
      const testFile = path.join(tempDir, 'safe.ts');
      fs.writeFileSync(testFile, safeCode);
      
      try {
        const audit = new DecaAudit(tempDir);
        const report = await audit.run();
        
        // Should have no critical findings
        expect(report.summary.critical).toBe(0);
        
        // Risk level should be low
        expect(report.summary.riskLevel).toBe('low');
      } finally {
        fs.rmSync(tempDir, { recursive: true });
      }
    });
  });
});

// Helper function to get all TypeScript files recursively
function getAllTsFiles(dir: string): string[] {
  const files: string[] = [];
  
  function scan(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        scan(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.ts')) {
        files.push(fullPath);
      }
    }
  }
  
  scan(dir);
  return files;
}

