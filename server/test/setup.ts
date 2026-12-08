import { afterAll } from "vitest";
import { pool } from "../src/plugins/pg";

// У каждого файла тестов свой экземпляр pool: закрываем, чтобы процесс не висел на соединениях
afterAll(() => pool.end());
