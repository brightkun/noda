// Тесты очищают таблицы. Имя базы обязано кончаться на _test, иначе можно стереть рабочую.
// asserts name is string: после вызова TS знает, что name уже строка, а не undefined.
// Через function, а не стрелку: у стрелки TS потребовал бы явный тип константы (TS2775)
export function assertTestDb(name: string | undefined): asserts name is string {
  if (!name?.endsWith("_test")) {
    throw new Error(
      `Тесты очищают базу, а «${name ?? ""}» не кончается на _test. Запуск отменён`,
    );
  }
}
