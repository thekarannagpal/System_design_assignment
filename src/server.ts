import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "./db";
import { authenticate, AuthRequest, signToken } from "./auth";
import { nextMonthlyDate } from "./dates";
import { notificationQueue } from "./queue";

const app = express();
app.use(helmet()); app.use(cors()); app.use(express.json());
const asyncRoute = (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req,res,next)).catch(next);
const registerSchema = z.object({ name:z.string().min(1).max(100), email:z.string().email(), password:z.string().min(8), timezone:z.string().default("Asia/Kolkata") });
const reminderSchema = z.object({
  title:z.string().min(1).max(120), category:z.enum(["STAFF_SALARY","RENT","ELECTRICITY","OTHER"]),
  amount:z.number().positive(), dueDay:z.number().int().min(1).max(31),
  frequency:z.literal("MONTHLY").default("MONTHLY"), timezone:z.string().default("Asia/Kolkata"),
  reminderDaysBefore:z.number().int().min(0).max(30).default(3)
});
app.get("/health", (_req,res)=>res.json({status:"ok"}));
app.post("/api/auth/register", asyncRoute(async(req,res)=>{
  const data=registerSchema.parse(req.body);
  const passwordHash=await bcrypt.hash(data.password,12);
  const user=await prisma.user.create({data:{name:data.name,email:data.email,passwordHash,timezone:data.timezone},select:{id:true,name:true,email:true,timezone:true}});
  res.status(201).json({success:true,data:{user,token:signToken(user.id)}});
}));
app.post("/api/auth/login", asyncRoute(async(req,res)=>{
  const data=z.object({email:z.string().email(),password:z.string()}).parse(req.body);
  const user=await prisma.user.findUnique({where:{email:data.email}});
  if(!user || !(await bcrypt.compare(data.password,user.passwordHash))) return res.status(401).json({success:false,error:"Invalid credentials"});
  res.json({success:true,data:{user:{id:user.id,name:user.name,email:user.email},token:signToken(user.id)}});
}));
app.get("/api/auth/me",authenticate,asyncRoute(async(req:AuthRequest,res)=> {
  const user=await prisma.user.findUnique({where:{id:req.userId},select:{id:true,name:true,email:true,timezone:true}});
  res.json({success:true,data:user});
}));
app.post("/api/reminders",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const d=reminderSchema.parse(req.body); const nextDueAt=nextMonthlyDate(d.dueDay,new Date(),d.timezone);
  const reminder=await prisma.reminder.create({data:{...d,userId:req.userId!,nextDueAt}});
  res.status(201).json({success:true,data:reminder});
}));
app.get("/api/reminders",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const page=Math.max(1,Number(req.query.page)||1), limit=Math.min(100,Math.max(1,Number(req.query.limit)||20));
  const where:any={userId:req.userId};
  if(req.query.category) where.category=String(req.query.category);
  if(req.query.active!==undefined) where.isActive=String(req.query.active)==="true";
  const [items,total]=await Promise.all([prisma.reminder.findMany({where,skip:(page-1)*limit,take:limit,orderBy:{nextDueAt:"asc"}}),prisma.reminder.count({where})]);
  res.json({success:true,data:items,pagination:{page,limit,total}});
}));
app.get("/api/reminders/:id",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const item=await prisma.reminder.findFirst({where:{id:req.params.id,userId:req.userId}});
  if(!item) return res.status(404).json({success:false,error:"Reminder not found"});
  res.json({success:true,data:item});
}));
app.put("/api/reminders/:id",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const d=reminderSchema.partial().parse(req.body);
  const existing=await prisma.reminder.findFirst({where:{id:req.params.id,userId:req.userId}});
  if(!existing) return res.status(404).json({success:false,error:"Reminder not found"});
  const dueDay=d.dueDay ?? existing.dueDay;
  const updated=await prisma.reminder.update({where:{id:existing.id},data:{...d,...(d.dueDay?{nextDueAt:nextMonthlyDate(dueDay,new Date(),d.timezone??existing.timezone)}:{})}});
  res.json({success:true,data:updated});
}));
app.delete("/api/reminders/:id",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const existing=await prisma.reminder.findFirst({where:{id:req.params.id,userId:req.userId}});
  if(!existing) return res.status(404).json({success:false,error:"Reminder not found"});
  await prisma.reminder.delete({where:{id:existing.id}});
  res.json({success:true,message:"Reminder deleted"});
}));
app.patch("/api/reminders/:id/status",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const d=z.object({isActive:z.boolean()}).parse(req.body);
  const existing=await prisma.reminder.findFirst({where:{id:req.params.id,userId:req.userId}});
  if(!existing) return res.status(404).json({success:false,error:"Reminder not found"});
  const updated=await prisma.reminder.update({where:{id:existing.id},data:{isActive:d.isActive}});
  res.json({success:true,data:updated});
}));
app.post("/api/reminders/:id/mark-paid",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const reminder=await prisma.reminder.findFirst({where:{id:req.params.id,userId:req.userId}});
  if(!reminder) return res.status(404).json({success:false,error:"Reminder not found"});
  const dueDate=new Date(reminder.nextDueAt); dueDate.setUTCHours(0,0,0,0);
  const payment=await prisma.payment.upsert({
    where:{reminderId_dueDate:{reminderId:reminder.id,dueDate}},
    create:{reminderId:reminder.id,userId:req.userId!,amount:reminder.amount,dueDate,status:"PAID",paidAt:new Date()},
    update:{status:"PAID",paidAt:new Date()}
  });
  const nextDueAt=nextMonthlyDate(reminder.dueDay,new Date(Date.now()+1000),reminder.timezone);
  await prisma.reminder.update({where:{id:reminder.id},data:{nextDueAt}});
  res.json({success:true,data:payment});
}));
app.get("/api/payments/history",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const data=await prisma.payment.findMany({where:{userId:req.userId},orderBy:{dueDate:"desc"},take:100});
  res.json({success:true,data});
}));
app.get("/api/payments/upcoming",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const data=await prisma.reminder.findMany({where:{userId:req.userId,isActive:true},orderBy:{nextDueAt:"asc"}});
  res.json({success:true,data});
}));
app.get("/api/dashboard/summary",authenticate,asyncRoute(async(req:AuthRequest,res)=>{
  const [reminders,payments]=await Promise.all([prisma.reminder.findMany({where:{userId:req.userId,isActive:true}}),prisma.payment.findMany({where:{userId:req.userId}})]);
  const total=reminders.reduce((s,r)=>s+Number(r.amount),0);
  res.json({success:true,data:{activeReminders:reminders.length,monthlyTotal:total,paidPayments:payments.filter(p=>p.status==="PAID").length,pendingPayments:payments.filter(p=>p.status==="PENDING").length,upcoming:reminders.sort((a,b)=>a.nextDueAt.getTime()-b.nextDueAt.getTime()).slice(0,5)}});
}));
app.use((err:any,_req:any,res:any,_next:any)=>{
  if(err instanceof z.ZodError) return res.status(400).json({success:false,error:"Validation failed",details:err.issues.map(i=>({field:i.path.join("."),message:i.message}))});
  if(err?.code==="P2002") return res.status(409).json({success:false,error:"Duplicate record"});
  console.error(err); res.status(500).json({success:false,error:"Internal server error"});
});
const port=Number(process.env.PORT)||4000;
if(require.main===module) app.listen(port,()=>console.log(`API listening on ${port}`));
export default app;
