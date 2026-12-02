import { dateAt } from "../lib/ignat-core";
import Ignat from "./ignat";

export const dynamic = "force-dynamic";

export default function Page() {
  return <Ignat initialDay={dateAt()} />;
}
