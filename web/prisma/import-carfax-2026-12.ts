import { Prisma, PrismaClient } from '@prisma/client';
import garage from '../data/garage.json';

// One-time, additive production import. Never run against a preview database.
const importedIds = [
    "2026-04-09-wa-title",
    "2026-06-11-downtown",
    "2026-07-13-downtown",
    "2026-07-21-your-family-automotive",
    "2026-09-12-your-family-auto-service"
];
const correctedIds = [
    "2010-02-15-bmw-seattle",
    "2010-08-24-bmw-seattle",
    "2014-10-31-bmw-seattle",
    "2015-01-13-bmw-seattle",
    "2015-11-04-bmw-seattle",
    "2017-01-12-bmw-seattle",
    "2017-02-27-bmw-seattle",
    "2018-05-19-bmw-seattle",
    "2018-12-04-bmw-seattle",
    "2019-06-06-bmw-seattle",
    "2020-10-27-bmw-seattle",
    "2021-10-19-bmw-seattle",
    "2022-11-01-bmw-seattle",
    "2024-07-09-bmw-seattle",
    "2024-07-18-bmw-seattle",
    "2025-08-11-bmw-seattle",
    "2025-08-23-bmw-seattle",
    "2026-05-08-downtown"
];
const prisma = new PrismaClient();
const latestMileage = 156995;
const serviceDate = '2026-07-21';

async function main() {
    if (process.env.VERCEL_ENV !== 'production') return;
    await prisma.$transaction(async (tx) => {
        // A transaction imports all five records together. Their presence is
        // the completion marker, so subsequent builds leave owner edits alone.
        if (await tx.serviceRecord.count({ where: { id: { in: importedIds } } }) === importedIds.length) return;
        const vehicle = await tx.vehicle.findUnique({ where: { vin: garage.vehicle.vin } });
        if (!vehicle) throw new Error('Production garage is not seeded; CARFAX import cancelled.');

        for (const record of garage.serviceRecords.filter(r => importedIds.includes(r.id))) {
            await tx.serviceRecord.upsert({
                where: { id: record.id },
                create: record,
                update: {},
            });
        }
        for (const record of garage.serviceRecords.filter(r => correctedIds.includes(r.id))) {
            const existing = await tx.serviceRecord.findUnique({ where: { id: record.id } });
            if (!existing) {
                await tx.serviceRecord.create({ data: record });
                continue;
            }
            const oldServices = Array.isArray(existing.services)
                ? existing.services.filter((s): s is string => typeof s === 'string') : [];
            const oldMileage = record.id === '2026-05-08-downtown' && existing.mileage === 86271;
            const services = [...new Set([
                ...oldServices.filter(s => !oldMileage || s !== 'Mileage inconsistency'),
                ...record.services,
            ])];
            await tx.serviceRecord.update({
                where: { id: record.id },
                data: {
                    services,
                    ...(oldMileage ? { mileage: null, flag: 'mileage_inconsistency' } : {}),
                    source: existing.source.includes('CARFAX Car Care') ? existing.source : existing.source + ' / CARFAX Car Care',
                },
            });
        }

        const notes = Array.isArray(vehicle.notes)
            ? vehicle.notes.filter((n): n is string => typeof n === 'string') : [];
        const clarification = garage.vehicle.notes.find(n => n.startsWith('Earlier 05/08/2026'))!;
        const updatedNotes = [...new Set([
            ...notes.filter(n => !n.startsWith('05/08/2026 Downtown Automotive record shows 86,271')),
            clarification,
            ...garage.vehicle.notes.filter(n => /^(06\/11|07\/13|07\/21|09\/12)\/2026/.test(n)),
        ])];
        await tx.vehicle.update({
            where: { vin: vehicle.vin },
            data: {
                notes: updatedNotes,
                ...(vehicle.currentMileage < latestMileage ? {
                    currentMileage: latestMileage,
                    currentMileageSource: garage.vehicle.currentMileageSource,
                } : {}),
            },
        });

        // Update only service-plan entries older than the CARFAX event,
        // preserving owner-entered later maintenance and all custom items.
        for (const title of ['Engine oil and filter', 'Brake fluid flush']) {
            const item = await tx.maintenanceItem.findFirst({ where: { title } });
            const reference = garage.maintenanceItems.find(i => i.title === title);
            if (!item || !reference || item.lastDoneDate >= serviceDate) continue;
            await tx.maintenanceItem.updateMany({
                where: { id: item.id, lastDoneDate: item.lastDoneDate, lastDoneMileage: item.lastDoneMileage },
                data: {
                    lastDoneDate: serviceDate,
                    lastDoneMileage: latestMileage,
                    dueMileage: latestMileage + (item.intervalMiles > 0 ? item.intervalMiles : 7500),
                    notes: reference.notes,
                    source: reference.source,
                },
            });
        }
        await tx.maintenanceItem.updateMany({
            where: { title: 'Mileage inconsistency review', notes: { startsWith: 'Investigate the 86,271-mile record' } },
            data: { notes: garage.maintenanceItems.find(i => i.title === 'Mileage inconsistency review')!.notes },
        });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    console.log('CARFAX service history import complete.');
}

main().catch(error => {
    console.error('CARFAX import failed:', error instanceof Error ? error.name : 'Unknown error');
    process.exitCode = 1;
}).finally(() => prisma.$disconnect());
