import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const departmentRows = [
    { code: "DENT", name: "General Dentistry (Demo)", description: "Demonstration category for general dental consultations.", icon: "stethoscope", color: "teal" },
    { code: "REST", name: "Restorative Dentistry (Demo)", description: "Demonstration category for restorative dental care.", icon: "activity", color: "blue" },
    { code: "PREV", name: "Preventive Dentistry (Demo)", description: "Demonstration category for preventive dental care.", icon: "heart-pulse", color: "green" },
  ];
  const codes = departmentRows.map((department) => department.code);
  await prisma.doctor.updateMany({ where: { id: { notIn: ["demo-dentist-one", "demo-dentist-two", "demo-dentist-three"] } }, data: { active: false } });
  await prisma.department.updateMany({ where: { code: { notIn: codes } }, data: { active: false } });
  await prisma.doctor.updateMany({ where: { demoRecord: true }, data: { active: false } });
  await prisma.user.updateMany({ where: { email: { endsWith: "@yekatit12.demo" } }, data: { active: false } });
  for (const department of departmentRows) {
    await prisma.department.upsert({ where: { code: department.code }, update: { ...department, active: true }, create: department });
  }
  const departments = Object.fromEntries((await prisma.department.findMany({ where: { code: { in: codes } } })).map((department) => [department.code, department]));

  const demoPassword = await bcrypt.hash(process.env.DEMO_PASSWORD || "DrAbiyDemo!2026", 12);
  const accounts = [
    { email: "patient@drabiy.demo", firstName: "Demo Patient", lastName: "One", role: "PATIENT", employeeId: null, title: null },
    { email: "reception@drabiy.demo", firstName: "Demo Reception", lastName: "Staff", role: "RECEPTIONIST", employeeId: "DEMO-RECEPTION", title: "Receptionist · demo" },
    { email: "dentist@drabiy.demo", firstName: "Demo Dentist", lastName: "One", role: "DENTIST", employeeId: "DEMO-DENTIST", title: "Dentist · demo" },
    { email: "cashier@drabiy.demo", firstName: "Demo Billing", lastName: "Staff", role: "CASHIER", employeeId: "DEMO-CASHIER", title: "Cashier · demo" },
    { email: "admin@drabiy.demo", firstName: "Demo Admin", lastName: "One", role: "ADMIN", employeeId: "DEMO-ADMIN", title: "Clinic administrator · demo" },
  ];
  const userByRole = {};
  for (const account of accounts) {
    const { employeeId, title, ...userFields } = account;
    const user = await prisma.user.upsert({
      where: { email: account.email },
      update: { ...userFields, passwordHash: demoPassword, active: true, phone: null },
      create: { ...userFields, passwordHash: demoPassword },
    });
    userByRole[account.role] = user;
    if (account.role === "PATIENT") {
      await prisma.patientProfile.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
    } else {
      await prisma.staffProfile.upsert({ where: { userId: user.id }, update: { employeeId, title }, create: { userId: user.id, employeeId, title } });
    }
  }

  const doctorRows = [
    { id: "demo-dentist-one", firstName: "Demo Dentist", lastName: "One", specialty: "General dentist (demo)", departmentCode: "DENT", userId: userByRole.DENTIST.id },
    { id: "demo-dentist-two", firstName: "Demo Dentist", lastName: "Two", specialty: "Restorative dentist (demo)", departmentCode: "REST", userId: null },
    { id: "demo-dentist-three", firstName: "Demo Dentist", lastName: "Three", specialty: "Preventive dentist (demo)", departmentCode: "PREV", userId: null },
  ];
  for (const row of doctorRows) {
    const doctor = await prisma.doctor.upsert({
      where: { id: row.id },
      update: { firstName: row.firstName, lastName: row.lastName, specialty: row.specialty, bio: "Fictional demonstration profile. Replace with clinic approved details before publication.", departmentId: departments[row.departmentCode].id, userId: row.userId, consultationFeeCents: 0, demoRecord: true, active: true },
      create: { id: row.id, firstName: row.firstName, lastName: row.lastName, specialty: row.specialty, bio: "Fictional demonstration profile. Replace with clinic approved details before publication.", departmentId: departments[row.departmentCode].id, userId: row.userId, consultationFeeCents: 0, demoRecord: true },
    });
    for (const weekday of [1, 2, 3, 4, 5]) {
      await prisma.doctorSchedule.upsert({
        where: { doctorId_weekday: { doctorId: doctor.id, weekday } },
        update: { startTime: "08:30", endTime: "12:30", slotDurationMinutes: 60, dailyCapacity: 4, active: true },
        create: { doctorId: doctor.id, weekday, startTime: "08:30", endTime: "12:30", slotDurationMinutes: 60, dailyCapacity: 4 },
      });
    }
  }

  const serviceRows = [
    { id: "demo-service-consultation", name: "Dental Consultation", nameAmharic: "የጥርስ ምክክር", description: "Demonstration service. The clinic must confirm this offering and its actual price.", descriptionAmharic: "የማሳያ አገልግሎት፤ ክሊኒኩ አገልግሎቱን እና ትክክለኛውን ዋጋ ማረጋገጥ አለበት።", priceCents: 50000, durationMinutes: 30 },
    { id: "demo-service-cleaning", name: "Dental Cleaning", nameAmharic: "የጥርስ ጽዳት", description: "Demonstration service. The clinic must confirm this offering and its actual price.", descriptionAmharic: "የማሳያ አገልግሎት፤ ክሊኒኩ አገልግሎቱን እና ትክክለኛውን ዋጋ ማረጋገጥ አለበት።", priceCents: 120000, durationMinutes: 45 },
    { id: "demo-service-filling", name: "Tooth Filling", nameAmharic: "ጥርስ መሙላት", description: "Demonstration service. The clinic must confirm this offering and its actual price.", descriptionAmharic: "የማሳያ አገልግሎት፤ ክሊኒኩ አገልግሎቱን እና ትክክለኛውን ዋጋ ማረጋገጥ አለበት።", priceCents: 180000, durationMinutes: 45 },
  ];
  for (const service of serviceRows) {
    await prisma.service.upsert({ where: { id: service.id }, update: { ...service, demoRecord: true, active: true }, create: { ...service, demoRecord: true } });
  }
  await prisma.service.updateMany({ where: { id: { notIn: serviceRows.map((service) => service.id) }, demoRecord: true }, data: { active: false } });

  const feesInitiallyEnabled = process.env.APPOINTMENT_FEES_ENABLED === "true" && Boolean(process.env.CHAPA_SECRET_KEY);
  const settings = [
    ["appointmentFeesEnabled", String(feesInitiallyEnabled)],
    ["queueAverageMinutes", "20"],
    ["clinicPhone", ""],
    ["clinicAddress", ""],
    ["clinicOpeningHours", ""],
    ["clinicContactVerified", "false"],
  ];
  for (const [key, value] of settings) {
    await prisma.systemSetting.upsert({ where: { key }, update: key === "appointmentFeesEnabled" ? { value } : {}, create: { key, value } });
  }
}

main().finally(async () => prisma.$disconnect());
