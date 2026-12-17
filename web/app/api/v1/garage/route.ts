import { NextResponse } from 'next/server';
import { getGarage } from '@/lib/repository';
import { timingSafeEqual, createHash } from 'node:crypto';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
    return NextResponse.json(await getGarage());
}

function error(message: string, status: number) {
    return NextResponse.json({ error: message }, { status });
}
function digest(value: string) {
    return createHash('sha256').update(value).digest();
}

export async function PATCH(request: Request) {
    const key = process.env.GARAGE_OWNER_KEY;
    if (!key || key.length < 24)
        return error('Set GARAGE_OWNER_KEY on the server (24+ characters) to enable editing.', 503);
    if (!timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest('Bearer ' + key)))
        return error('Incorrect owner key.', 403);
    const body = await request.json().catch(() => null);
    const { vin, mileage, previous } = body ?? {};
    if (
        typeof vin !== 'string' ||
        ![previous, mileage].every((m) => Number.isInteger(m) && m >= 0 && m <= 9999999) ||
        mileage <= previous
    )
        return error('Enter a whole number above the current mileage.', 400);
    const timestamp = new Date().toISOString();
    const date = timestamp.slice(0, 10);
    const source = 'Owner reading · ' + date;
    try {
        const record = await prisma.$transaction(async (tx) => {
            const result = await tx.vehicle.updateMany({
                where: { vin, currentMileage: previous },
                data: { currentMileage: mileage, currentMileageSource: source },
            });
            if (!result.count) return null;
            return tx.serviceRecord.create({
                data: {
                    id: 'odometer:' + timestamp,
                    date,
                    mileage,
                    provider: 'Owner',
                    location: '',
                    services: ['Odometer reading'],
                    source,
                },
            });
        });
        if (!record) return error('The mileage changed. Refresh before updating.', 409);
        return NextResponse.json({ record });
    } catch {
        return error('Could not confirm the reading. Refresh and check before retrying.', 500);
    }
}
