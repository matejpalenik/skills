import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "artifacts", "node_modules"] },
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/explicit-member-accessibility": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
    },
  },
);
