/**
 * TypeScript AST Visitor
 * Extract exports using TypeScript compiler API
 */
import * as fs from 'fs';
import { ModuleExports } from '../types';

// ============================================================================
// TYPES
// ============================================================================

/** TypeScript module - dynamically imported */
type TSModule = typeof import('typescript');

/** Visitor context passed to handler functions */
interface VisitorContext {
  ts: TSModule;
  result: ModuleExports;
}

// ============================================================================
// AST HANDLER FUNCTIONS
// ============================================================================

/**
 * Handle function declaration export
 */
function handleFunctionDeclaration(
  ctx: VisitorContext,
  node: any
): void {
  const { ts, result } = ctx;
  
  if (!node.name) return;
  
  const name = node.name.text;
  const isAsync = node.modifiers?.some(
    (m: any) => m.kind === ts.SyntaxKind.AsyncKeyword
  ) ?? false;
  
  // Hook detection: useXxx pattern
  if (name.startsWith('use') && name.length > 3) {
    result.hooks.push({ name });
  } else {
    result.functions.push({ name, async: isAsync });
  }
  result.raw.push(name);
}

/**
 * Handle variable statement export (const X = ...)
 */
function handleVariableStatement(
  ctx: VisitorContext,
  node: any
): void {
  const { ts, result } = ctx;
  
  for (const decl of node.declarationList.declarations) {
    if (!ts.isIdentifier(decl.name)) continue;
    
    const name = decl.name.text;
    
    // Check if it's a function (arrow function or function expression)
    if (decl.initializer && 
        (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer))) {
      handleFunctionVariable(ctx, name, decl.initializer);
    } else {
      result.constants.push(name);
    }
    result.raw.push(name);
  }
}

/**
 * Handle function assigned to variable (arrow function, function expression)
 */
function handleFunctionVariable(
  ctx: VisitorContext,
  name: string,
  initializer: any
): void {
  const { ts, result } = ctx;
  
  const isAsync = initializer.modifiers?.some(
    (m: any) => m.kind === ts.SyntaxKind.AsyncKeyword
  ) ?? false;
  
  // React component detection (PascalCase)
  if (/^[A-Z]/.test(name)) {
    result.components.push({ name });
  } 
  // Hook detection (useXxx)
  else if (name.startsWith('use') && name.length > 3) {
    result.hooks.push({ name });
  } 
  // Regular function
  else {
    result.functions.push({ name, async: isAsync });
  }
}

/**
 * Handle type/interface/enum/class declaration
 */
function handleTypeDeclaration(
  ctx: VisitorContext,
  node: any,
  kind: 'type' | 'interface' | 'enum' | 'class'
): void {
  const { result } = ctx;
  
  if (!node.name) return;
  
  const name = node.name.text;
  result.types.push({ name, kind });
  result.raw.push(name);
}

/**
 * Handle default export
 */
function handleExportAssignment(ctx: VisitorContext): void {
  ctx.result.raw.push('default');
}

// ============================================================================
// MAIN VISITOR
// ============================================================================

/**
 * Check if a node has an export modifier
 */
function isExported(ts: TSModule, node: any): boolean {
  return node.modifiers?.some(
    (m: any) => m.kind === ts.SyntaxKind.ExportKeyword
  ) ?? false;
}

/**
 * Create the AST visitor function
 */
function createVisitor(ctx: VisitorContext): (node: any) => void {
  const { ts } = ctx;
  
  const visit = (node: any): void => {
    const exported = isExported(ts, node);

    // Skip non-exported nodes (except export declarations)
    if (!exported && !ts.isExportDeclaration(node) && !ts.isExportAssignment(node)) {
      ts.forEachChild(node, visit);
      return;
    }

    // Route to specific handlers
    if (ts.isFunctionDeclaration(node)) {
      handleFunctionDeclaration(ctx, node);
    } else if (ts.isVariableStatement(node)) {
      handleVariableStatement(ctx, node);
    } else if (ts.isTypeAliasDeclaration(node)) {
      handleTypeDeclaration(ctx, node, 'type');
    } else if (ts.isInterfaceDeclaration(node)) {
      handleTypeDeclaration(ctx, node, 'interface');
    } else if (ts.isEnumDeclaration(node)) {
      handleTypeDeclaration(ctx, node, 'enum');
    } else if (ts.isClassDeclaration(node)) {
      handleTypeDeclaration(ctx, node, 'class');
    } else if (ts.isExportAssignment(node)) {
      handleExportAssignment(ctx);
    }

    ts.forEachChild(node, visit);
  };
  
  return visit;
}

// ============================================================================
// MAIN EXPORT EXTRACTION
// ============================================================================

/**
 * Use TypeScript compiler to extract detailed exports
 * This is more accurate than regex
 */
export function extractExportsWithTS(filePath: string): ModuleExports | null {
  try {
    // Dynamic import to avoid hard dependency
    const ts: TSModule = require('typescript');
    const content = fs.readFileSync(filePath, 'utf-8');
    
    const sourceFile = ts.createSourceFile(
      filePath,
      content,
      ts.ScriptTarget.Latest,
      true
    );

    const result: ModuleExports = {
      functions: [],
      components: [],
      hooks: [],
      types: [],
      constants: [],
      raw: []
    };

    const ctx: VisitorContext = { ts, result };
    const visit = createVisitor(ctx);
    
    visit(sourceFile);
    
    return result;
  } catch {
    return null;
  }
}

