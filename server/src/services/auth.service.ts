import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../plugins/pg";
import { JWT_SECRET, SESSION_TTL_SECONDS } from "../config/auth";
import { apiError } from "../utils/apiError";
import { isUniqueViolation } from "../utils/isUniqueViolation";
import { LoginInput, RegisterInput } from "../schemas/auth.schema";

const BCRYPT_ROUNDS = 10;

// Если email не найден, всё равно сравниваем пароль с этим хешем:
// иначе по времени ответа можно понять, зарегистрирован ли email
const DUMMY_HASH = bcrypt.hashSync("noda-dummy-password", BCRYPT_ROUNDS);

const INVALID_CREDENTIALS = "Неверный email или пароль";

// expiresAt есть только у песочницы (E1), у обычного пользователя null
export type PublicUser = { id: number; email: string; expiresAt: Date | null };

type UserWithHash = PublicUser & { passwordHash: string };

export const register = async (input: RegisterInput): Promise<PublicUser> => {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  try {
    const { rows } = await pool.query<PublicUser>(
      `insert into users (email, password_hash) values ($1, $2)
       returning id, email, expires_at as "expiresAt"`,
      [input.email, passwordHash],
    );
    const user = rows[0];

    if (!user) throw new Error("Пользователь не создался");

    return user;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw apiError.conflict("Пользователь с таким email уже есть");
    }
    throw err;
  }
};

export const login = async (input: LoginInput): Promise<PublicUser> => {
  const { rows } = await pool.query<UserWithHash>(
    `select id, email, expires_at as "expiresAt", password_hash as "passwordHash"
     from users where email = $1`,
    [input.email],
  );
  const user = rows[0];

  // У демо-пользователя без DEMO_PASSWORD вместо хеша заглушка "!": войти им нельзя
  const hasPassword = user?.passwordHash.startsWith("$2") === true;
  const matches = await bcrypt.compare(
    input.password,
    hasPassword && user ? user.passwordHash : DUMMY_HASH,
  );

  if (!user || !hasPassword || !matches) {
    throw apiError.unauthorized(INVALID_CREDENTIALS);
  }

  return { id: user.id, email: user.email, expiresAt: user.expiresAt };
};

export const getUser = async (userId: number): Promise<PublicUser> => {
  const { rows } = await pool.query<PublicUser>(
    'select id, email, expires_at as "expiresAt" from users where id = $1',
    [userId],
  );
  const user = rows[0];

  // Токен валиден, а пользователя уже нет: считаем, что сессии нет
  if (!user) throw apiError.unauthorized("Нужно войти");

  return user;
};

export const signSession = (userId: number, ttlSeconds = SESSION_TTL_SECONDS): string =>
  jwt.sign({}, JWT_SECRET, {
    subject: String(userId),
    expiresIn: ttlSeconds,
    algorithm: "HS256",
  });

// null для любого невалидного токена: подделка, истёк срок, мусор
export const verifySession = (token: string): number | null => {
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });

    if (typeof payload === "string") return null;

    const userId = Number(payload.sub);

    return Number.isInteger(userId) && userId > 0 ? userId : null;
  } catch {
    return null;
  }
};
