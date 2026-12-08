import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          // Express узнаёт обработчик ошибок по 4 аргументам: неиспользуемый next пишем как _next
          argsIgnorePattern: "^_",
          // const { maxAge, ...rest } = obj: так убирают поле из объекта, maxAge не нужен
          ignoreRestSiblings: true,
        },
      ],
    },
  },
]);
