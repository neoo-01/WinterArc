/**
 * ESLint flat configuration for WinterArc.
 * Runs `@firebase/eslint-plugin-security-rules` recommended checks across the repo while
 * ignoring generated build output (`dist/`, `dev-dist/`) and installed dependencies (`node_modules/`).
 * Linked to: `firestore.rules` (security rules linted automatically by `npx eslint .`).
 */
import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'dev-dist/**/*', 'node_modules/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
