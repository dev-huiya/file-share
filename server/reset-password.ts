// 관리자 비밀번호를 잊었을 때: 비밀번호만 지우고 파일과 설정은 그대로 둔다.
import path from "node:path"
import { Db } from "./db.ts"

const db = new Db(path.resolve(process.env.DATA_DIR ?? "data"))
db.transaction(() => {
  db.run("DELETE FROM settings WHERE key = 'adminPasswordHash'")
  db.run("DELETE FROM sessions WHERE role = 'admin'")
})
db.close()
console.log("관리자 비밀번호를 지웠습니다. 다시 시작하면 로그에 새 셋업 코드가 나옵니다.")
console.log("Admin password cleared. Restart, then look for the new setup code in the log.")
