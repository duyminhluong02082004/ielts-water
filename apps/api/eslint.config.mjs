import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // TypeScript's own compiler already catches unresolved identifiers;
      // the base JS rule false-positives on ambient/Node globals in .ts files.
      "no-undef": "off",
    },
  },
  {
    ignores: ["dist/**"],
  },
);
