import { computeAndStoreKpis } from "../src/lib/kpis";
import { prisma } from "../src/lib/prisma";

async function main() {
  await prisma.exception.updateMany({ data: { incident: false } });
  const v = await computeAndStoreKpis();
  console.log(
    v.map((x) => `${x.department}.${x.metricKey}=${x.insufficient ? "INS" : x.value}`).join("\n"),
  );
  await prisma.$disconnect();
}

main();
