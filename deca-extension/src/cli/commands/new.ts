/**
 * deca new - Create new project with DECA
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { DecaEngine } from '../../DecaEngine';
import { colors, log, logSuccess, logError, logWarning } from '../utils';

export async function runNew(projectName: string, template?: string): Promise<void> {
  log(`\nCreating new project: ${projectName}`, colors.cyan);
  
  const projectPath = path.join(process.cwd(), projectName);
  
  // Check if directory exists
  if (fs.existsSync(projectPath)) {
    logError(`Directory "${projectName}" already exists`);
    process.exit(1);
  }
  
  try {
    // Create directory
    fs.mkdirSync(projectPath, { recursive: true });
    log(`  Created directory: ${projectName}`, colors.dim);
    
    // Initialize based on template (secure: uses spawnSync to prevent command injection)
    if (template === 'react') {
      log('  Initializing React project...', colors.dim);
      const result = spawnSync('npx', ['create-react-app', projectName, '--template', 'typescript'], { 
        cwd: process.cwd(), 
        stdio: 'inherit',
        shell: false 
      });
      if (result.status !== 0) {
        throw new Error('create-react-app failed');
      }
    } else if (template === 'next') {
      log('  Initializing Next.js project...', colors.dim);
      const result = spawnSync('npx', ['create-next-app', projectName, '--typescript', '--tailwind', '--app'], { 
        cwd: process.cwd(), 
        stdio: 'inherit',
        shell: false 
      });
      if (result.status !== 0) {
        throw new Error('create-next-app failed');
      }
    } else if (template === 'express') {
      log('  Initializing Express project with security best practices...', colors.dim);
      const initResult = spawnSync('npm', ['init', '-y'], { cwd: projectPath, stdio: 'pipe', encoding: 'utf-8' });
      if (initResult.error || initResult.status !== 0) {
        const errMsg = initResult.error?.message || initResult.stderr || 'Unknown error';
        throw new Error(`npm init failed: ${errMsg}`);
      }
      const installResult = spawnSync('npm', ['install', 'express', 'helmet', 'cors', 'express-rate-limit', 'typescript', 'ts-node', '@types/node', '@types/express', '@types/cors'], { 
        cwd: projectPath, 
        stdio: 'pipe',
        encoding: 'utf-8'
      });
      if (installResult.error || installResult.status !== 0) {
        const errMsg = installResult.error?.message || installResult.stderr || 'Unknown error';
        throw new Error(`npm install failed: ${errMsg}`);
      }
      
      // Create Express structure with security middleware
      fs.mkdirSync(path.join(projectPath, 'src'), { recursive: true });
      fs.writeFileSync(path.join(projectPath, 'src/index.ts'), `import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet()); // Sets security headers (CSP, X-Frame-Options, etc.)
app.disable('x-powered-by'); // Hide server info

// CORS configuration - customize for your allowed origins
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'];
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Body parsing
app.use(express.json());

// Routes
app.get('/', (req, res) => {
  res.json({ message: 'Hello from Express!' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(\`Server running on port \${PORT}\`);
});
`);
      fs.writeFileSync(path.join(projectPath, 'tsconfig.json'), JSON.stringify({
        compilerOptions: {
          target: "ES2020",
          module: "commonjs",
          outDir: "./dist",
          rootDir: "./src",
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true
        }
      }, null, 2));
      
      // Create .env.example for documentation
      fs.writeFileSync(path.join(projectPath, '.env.example'), `# Server Configuration
PORT=3000

# CORS - comma-separated list of allowed origins
ALLOWED_ORIGINS=http://localhost:3000,https://yourdomain.com
`);
    } else {
      // Default: simple Node.js project
      log('  Initializing Node.js project...', colors.dim);
      const initResult = spawnSync('npm', ['init', '-y'], { cwd: projectPath, stdio: 'pipe', encoding: 'utf-8' });
      if (initResult.error || initResult.status !== 0) {
        const errMsg = initResult.error?.message || initResult.stderr || 'Unknown error';
        throw new Error(`npm init failed: ${errMsg}`);
      }
      fs.mkdirSync(path.join(projectPath, 'src'), { recursive: true });
      fs.writeFileSync(path.join(projectPath, 'src/index.ts'), `console.log('Hello, DECA!');\n`);
    }
    
    // Initialize git (secure: uses spawnSync to prevent command injection)
    log('  Initializing git...', colors.dim);
    try {
      spawnSync('git', ['init'], { cwd: projectPath, stdio: 'pipe' });
      spawnSync('git', ['config', 'user.email', 'deca@local'], { cwd: projectPath, stdio: 'pipe' });
      spawnSync('git', ['config', 'user.name', 'DECA'], { cwd: projectPath, stdio: 'pipe' });
    } catch {
      logWarning('  Git initialization skipped');
    }
    
    // Initialize DECA
    log('  Initializing DECA...', colors.dim);
    try {
      const engine = new DecaEngine();
      await engine.install(projectPath);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logWarning(`  DECA initialization skipped: ${message}`);
    }
    
    // Initial commit (secure: uses spawnSync to prevent command injection)
    log('  Creating initial commit...', colors.dim);
    try {
      spawnSync('git', ['add', '-A'], { cwd: projectPath, stdio: 'pipe' });
      spawnSync('git', ['commit', '-m', 'Initial commit with DECA verification'], { cwd: projectPath, stdio: 'pipe' });
    } catch {
      logWarning('  Initial commit skipped');
    }
    
    logSuccess(`Project "${projectName}" created successfully!`);
    
    console.log('');
    log('📋 Next steps:', colors.bright);
    log(`  cd ${projectName}`, colors.cyan);
    log('  deca start --description "First coding session"', colors.cyan);
    log('  # ... write code ...', colors.dim);
    log('  deca reconcile', colors.cyan);
    log('  deca end', colors.cyan);
    
  } catch (err: any) {
    logError(`Project creation failed: ${err.message}`);
    // Cleanup on failure
    if (fs.existsSync(projectPath)) {
      fs.rmSync(projectPath, { recursive: true, force: true });
    }
    process.exit(1);
  }
}

