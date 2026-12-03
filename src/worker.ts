import "dotenv/config";
import { Worker } from "bullmq";
import { connection } from "./queue";
import { prisma } from "./db";
import { sendNotification } from "./notifications";

const worker=new Worker("payment-notifications",async job=>{
  const {reminderId,userId,dueDate,type}=job.data;
  const reminder=await prisma.reminder.findFirst({where:{id:reminderId,userId,isActive:true}});
  if(!reminder) return {skipped:true,reason:"Reminder inactive or deleted"};
  const log=await prisma.notificationLog.findFirst({where:{reminderId,dueDate:new Date(dueDate),notificationType:type}});
  if(!log || log.status==="SENT") return {skipped:true,reason:"Already sent or log missing"};
  await prisma.notificationLog.update({where:{id:log.id},data:{status:"PROCESSING",attempts:{increment:1}}});
  await sendNotification({userId,title:`${reminder.title} reminder`,body:`Payment of ${reminder.amount} is ${type==="DUE"?"due today":`due on ${new Date(dueDate).toLocaleDateString()}`}.`});
  await prisma.notificationLog.update({where:{id:log.id},data:{status:"SENT",sentAt:new Date()}});
  return {sent:true};
},{connection,concurrency:50});
worker.on("failed",(job,err)=>console.error("notification job failed",job?.id,err));
console.log("Notification worker started");
