import "dotenv/config";
import { run, db } from "../apps/server/db";
if (
  !process.argv[2] ||
  !run("UPDATE users SET admin=1 WHERE name=?", process.argv[2]).changes
)
  throw Error("Сначала зарегистрируйте игрока и укажите ник");
db.close();
console.log("Права администратора выданы");
