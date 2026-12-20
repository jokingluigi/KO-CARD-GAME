/** 임시 검사 DB만 만들거나 지우도록 주소와 이름을 좁힌다. */
export function localQaDatabaseUrls(address, pid) {
  const admin = new URL(address);
  if (
    !["127.0.0.1", "localhost"].includes(admin.hostname) ||
    admin.search ||
    !["/postgres", "/ko_cosmetics_qa"].includes(admin.pathname) ||
    !["postgres:", "postgresql:"].includes(admin.protocol)
  )
    throw Error("검사 DB 관리 연결은 지정된 로컬 PostgreSQL만 허용합니다.");
  if (!Number.isSafeInteger(pid) || pid < 1)
    throw Error("검사 프로세스 번호가 올바르지 않습니다.");
  const name = "shop_decks_qa_" + pid,
    database = new URL(admin);
  database.pathname = "/" + name;
  return { admin: admin.href, database: database.href, name };
}
