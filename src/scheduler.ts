import "dotenv/config";
import { prisma } from "./db";
import { notificationQueue } from "./queue";
import { nextMonthlyDate } from "./dates";

async function tick() {
  const now=new Date(), horizon=new Date(now.getTime()+48*60*60*1000);
  const reminders=await prisma.reminder.findMany({
    where:{isActive:true,nextDueAt:{lte:horizon}},
    take:1000,orderBy:{nextDueAt:"asc"}
  });
  for(const r of reminders) {
    const due=new Date(r.nextDueAt);
    const advance=new Date(due.getTime()-r.reminderDaysBefore*86400000);
    const types:[string,Date][]=[["ADVANCE",advance],["DUE",due]];
    for(const [type,when] of types) {
      if(when>now) continue;
      try {
        await prisma.notificationLog.create({data:{reminderId:r.id,userId:r.userId,dueDate:due,notificationType:type,status:"QUEUED"}});
        await notificationQueue.add("send-reminder",{reminderId:r.id,userId:r.userId,dueDate:due.toISOString(),type},{jobId:`${r.id}-${due.toISOString().slice(0,10)}-${type}`,attempts:5,backoff:{type:"exponential",delay:5000},removeOnComplete:1000,removeOnFail:5000});
      } catch(e:any) {
        if(e?.code!=="P2002") console.error("scheduler enqueue failed",e);
      }
    }
    // Move schedule forward only after due-date notification window is reached.
    if(due<=now) await prisma.reminder.updateMany({where:{id:r.id,nextDueAt:r.nextDueAt},data:{nextDueAt:nextMonthlyDate(r.dueDay,new Date(due.getTime()+1000),r.timezone)}});
  }
}
async function main() {
  console.log("Scheduler started");
  while(true) {
    try { await tick(); } catch(e) { console.error("scheduler tick failed",e); }
    await new Promise(r=>setTimeout(r,(Number(process.env.SCHEDULER_INTERVAL_SECONDS)||60)*1000));
  }
}
main().catch(e=>{console.error(e);process.exit(1);});
