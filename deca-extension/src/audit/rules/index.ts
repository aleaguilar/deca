/**
 * DECA Audit Rules Registry
 * 
 * All audit rules are registered here for the audit engine.
 * To add new rules:
 * 1. Create a new file in this directory
 * 2. Export an array of AuditRule objects
 * 3. Import and add to allRules below
 */

import { AuditRule } from '../types';
import sqlInjectionRules from './sql-injection';
import owaspRules from './owasp-patterns';
import modularizationRules from './modularization';
import enhancedSecurityRules from './security-enhanced';
import securityHeaderRules from './security-headers';
import databaseSecurityRules from './database-security';

// Combine all rules
export const allRules: AuditRule[] = [
  ...sqlInjectionRules,
  ...owaspRules,
  ...modularizationRules,
  ...enhancedSecurityRules,
  ...securityHeaderRules,
  ...databaseSecurityRules,
];

// Export individual rule sets for selective loading
export { sqlInjectionRules } from './sql-injection';
export { owaspRules } from './owasp-patterns';
export { modularizationRules } from './modularization';
export { enhancedSecurityRules } from './security-enhanced';
export { securityHeaderRules } from './security-headers';
export { databaseSecurityRules } from './database-security';

// Rule categories
export const rulesByCategory = {
  security: allRules.filter(r => r.category === 'security'),
  quality: allRules.filter(r => r.category === 'quality'),
  performance: allRules.filter(r => r.category === 'performance'),
  maintainability: allRules.filter(r => r.category === 'maintainability'),
};

// Get rule by ID
export function getRuleById(id: string): AuditRule | undefined {
  return allRules.find(r => r.id === id);
}

// Get rules by name pattern (safe substring search to avoid ReDoS)
export function getRulesByName(pattern: string): AuditRule[] {
  // Normalize the pattern: treat null/undefined/empty as empty string, trim, lowercase
  const normalizedPattern = (pattern ?? '').trim().toLowerCase();
  
  // If pattern is empty, return all rules
  if (!normalizedPattern) {
    return [...allRules];
  }
  
  // Safe case-insensitive substring search instead of RegExp
  return allRules.filter(r => 
    r.name.toLowerCase().includes(normalizedPattern) || 
    r.id.toLowerCase().includes(normalizedPattern)
  );
}

export default allRules;
