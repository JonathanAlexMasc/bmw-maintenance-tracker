'use client';

import {
    Activity,
    AlertTriangle,
    CalendarClock,
    CheckCircle2,
    ClipboardList,
    Gauge,
    Plus,
    Wrench,
} from 'lucide-react';
import Showcase from './Showcase';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import type { MaintenanceItem, ServiceRecord, Vehicle } from '@/lib/maintenance';

const emptyVehicle: Vehicle = {
    year: 0,
    make: '',
    model: '',
    series: '',
    vin: '',
    body: '',
    engine: '',
    fuel: '',
    drive: '',
    color: '',
    currentMileage: 0,
    currentMileageSource: '',
    notes: [],
};

type Priority = 'overdue' | 'due-soon' | 'scheduled' | 'complete';

type GarageResponse = {
    owner: boolean;
    vehicle: Vehicle;
    maintenanceItems: MaintenanceItem[];
    serviceRecords: ServiceRecord[];
};

function getPriority(item: MaintenanceItem, currentMileage: number): Priority {
    const remaining = item.dueMileage - currentMileage;

    if (remaining < 0) {
        return 'overdue';
    }

    if (remaining <= 1500) {
        return 'due-soon';
    }

    return 'scheduled';
}

function priorityLabel(priority: Priority) {
    const labels: Record<Priority, string> = {
        overdue: 'Overdue',
        'due-soon': 'Due soon',
        scheduled: 'Scheduled',
        complete: 'Complete',
    };

    return labels[priority];
}

function formatMileage(value: number) {
    return new Intl.NumberFormat('en-US').format(value);
}

function formatCurrency(value: number) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(value);
}

function formatDate(value: string) {
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${value}T00:00:00.000Z`));
}

function formatRecordMileage(record: ServiceRecord) {
    return typeof record.mileage === 'number' ? `${formatMileage(record.mileage)} mi` : 'Mileage not listed';
}

export default function Home() {
    const [items, setItems] = useState<MaintenanceItem[]>([]);
    const [garageVehicle, setGarageVehicle] = useState<Vehicle>(emptyVehicle);
    const [records, setRecords] = useState<ServiceRecord[]>([]);
    const [title, setTitle] = useState('');
    const [dueMileage, setDueMileage] = useState('');
    const [estimatedCost, setEstimatedCost] = useState('');
    const [filter, setFilter] = useState<'all' | Priority>('all');

    const [failed, setFailed] = useState(false);
    const [owner, setOwner] = useState(false);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState('');
    const currentMileage = garageVehicle.currentMileage;

    useEffect(() => {
        const login = new URLSearchParams(location.search).get('login');
        if (login) {
            setNotice(
                login === 'setup'
                    ? 'Owner sign-in needs GitHub OAuth configuration.'
                    : login === 'denied'
                      ? 'Only the garage owner can edit.'
                      : 'Sign-in did not complete. Try again.',
            );
            history.replaceState(null, '', '/');
        }
        async function loadGarage() {
            try {
                const response = await fetch('/api/v1/garage');

                if (!response.ok) {
                    setFailed(true);
                    return;
                }

                const data = (await response.json()) as GarageResponse;
                setOwner(data.owner);
                setGarageVehicle(data.vehicle);
                setItems(data.maintenanceItems);
                setRecords(data.serviceRecords);
            } catch {
                setFailed(true);
            }
        }

        void loadGarage();
    }, []);
    const filteredItems = useMemo(() => {
        return items
            .filter((item) => filter === 'all' || getPriority(item, currentMileage) === filter)
            .sort((a, b) => a.dueMileage - b.dueMileage);
    }, [filter, items, currentMileage]);

    const overdueCount = items.filter((item) => getPriority(item, currentMileage) === 'overdue').length;
    const dueSoonCount = items.filter((item) => getPriority(item, currentMileage) === 'due-soon').length;
    const nextItem = items.length > 0 ? [...items].sort((a, b) => a.dueMileage - b.dueMileage)[0] : null;
    const latestRecords = records
        .filter((r) => !r.id.startsWith('odometer:'))
        .sort((a, b) => b.date.localeCompare(a.date));
    const forecastCost = items
        .filter((item) => item.dueMileage - currentMileage <= 5000)
        .reduce((total, item) => total + item.estimatedCost, 0);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const parsedMileage = Number(dueMileage);
        const parsedCost = Number(estimatedCost || 0);

        if (!title.trim() || !Number.isFinite(parsedMileage)) {
            return;
        }

        const added = await writeItem({
            title: title.trim(),
            dueMileage: parsedMileage,
            estimatedCost: parsedCost,
        });
        if (added) {
            setTitle('');
            setDueMileage('');
            setEstimatedCost('');
        }
    }
    async function writeItem(body: Partial<MaintenanceItem>, id?: number) {
        if (!owner || saving) return false;
        setSaving(true);
        setNotice('');
        try {
            const response = await fetch('/api/v1/maintenance-items' + (id === undefined ? '' : '/' + id), {
                method: id === undefined ? 'POST' : 'PATCH',
                headers: { 'Content-Type': 'application/json', 'X-Garage-Action': '1' },
                body: JSON.stringify(body),
            });
            if (response.status === 403) {
                setOwner(false);
                setNotice('Sign in again to edit.');
                return false;
            }
            if (!response.ok) throw new Error();
            const saved: MaintenanceItem = await response.json();
            setItems((rows) =>
                id === undefined ? [...rows, saved] : rows.map((r) => (r.id === id ? saved : r)),
            );
            return true;
        } catch {
            setNotice('Save could not be confirmed. Reload to check your garage.');
            return false;
        } finally {
            setSaving(false);
        }
    }

    async function markDone(item: MaintenanceItem) {
        const updates = {
            lastDoneMileage: currentMileage,
            lastDoneDate: new Date().toISOString().slice(0, 10),
            dueMileage: currentMileage + (item.intervalMiles > 0 ? item.intervalMiles : 7500),
        };

        await writeItem(updates, item.id);
    }

    return (
        <main id="garage">
            {notice && (
                <div role="alert" className="notice">
                    {notice}
                    <button onClick={() => setNotice('')}>Dismiss</button>
                </div>
            )}
            <Showcase
                owner={owner}
                vehicle={garageVehicle}
                records={records}
                failed={failed}
                onSave={(record) => {
                    setGarageVehicle({
                        ...garageVehicle,
                        currentMileage: record.mileage!,
                        currentMileageSource: record.source,
                    });
                    setRecords((prev) => [record, ...prev]);
                }}
            />
            {garageVehicle.vin && (
                <>
                    <div id="plan" className="section-title">
                        <h2>Maintenance</h2>
                        {owner && (
                            <a href="#quick">
                                <Plus size={17} /> Add item
                            </a>
                        )}
                    </div>
                    <section className="stats-grid" aria-label="Maintenance overview">
                        <article className="metric">
                            <AlertTriangle size={22} />
                            <span>Overdue</span>
                            <strong>{overdueCount}</strong>
                        </article>
                        <article className="metric">
                            <CalendarClock size={22} />
                            <span>Due soon</span>
                            <strong>{dueSoonCount}</strong>
                        </article>
                        <article className="metric">
                            <Gauge size={22} />
                            <span>Next service</span>
                            <strong>{nextItem ? `${formatMileage(nextItem.dueMileage)} mi` : 'N/A'}</strong>
                        </article>
                        <article className="metric">
                            <Activity size={22} />
                            <span>5k mi forecast</span>
                            <strong>{formatCurrency(forecastCost)}</strong>
                        </article>
                    </section>

                    <section className={owner ? 'workspace' : 'workspace public-plan'}>
                        {owner && (
                            <aside className="panel" id="quick">
                                <div className="panel-heading">
                                    <h2>Quick add</h2>
                                    <Plus size={20} />
                                </div>
                                <form className="quick-form" onSubmit={handleSubmit}>
                                    <label>
                                        Item
                                        <input
                                            value={title}
                                            onChange={(event) => setTitle(event.target.value)}
                                            required
                                            placeholder="Alignment check"
                                        />
                                    </label>
                                    <label>
                                        Due mileage
                                        <input
                                            inputMode="numeric"
                                            value={dueMileage}
                                            onChange={(event) => setDueMileage(event.target.value)}
                                            required
                                            pattern="[0-9]+"
                                            placeholder="160000"
                                        />
                                    </label>
                                    <label>
                                        Estimated cost
                                        <input
                                            inputMode="numeric"
                                            value={estimatedCost}
                                            onChange={(event) => setEstimatedCost(event.target.value)}
                                            pattern="[0-9]+"
                                            placeholder="160"
                                        />
                                    </label>
                                    <button disabled={saving} type="submit">
                                        <Plus size={18} />
                                        Add item
                                    </button>
                                </form>

                                <div className="service-note">
                                    <Wrench size={20} />
                                    <p>
                                        {formatMileage(currentMileage)} mi ·{' '}
                                        {garageVehicle.currentMileageSource}
                                    </p>
                                </div>
                            </aside>
                        )}

                        <section className="maintenance-list" aria-label="Maintenance items">
                            <div className="list-toolbar">
                                <h2>Maintenance plan</h2>
                                <div className="filters" aria-label="Filter maintenance items">
                                    {(['all', 'overdue', 'due-soon', 'scheduled'] as const).map((value) => (
                                        <button
                                            className={filter === value ? 'active' : ''}
                                            key={value}
                                            onClick={() => setFilter(value)}
                                            type="button"
                                        >
                                            {value === 'all' ? 'All' : priorityLabel(value)}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="items">
                                {!filteredItems.length && <p>No items in this view.</p>}
                                {filteredItems.map((item) => {
                                    const priority = getPriority(item, currentMileage);
                                    const milesRemaining = item.dueMileage - currentMileage;

                                    return (
                                        <article className="item-card" key={item.id}>
                                            <div className="item-main">
                                                <div className={`status-dot ${priority}`} />
                                                <div>
                                                    <div className="item-title-row">
                                                        <h3>{item.title}</h3>
                                                        <span className={`status-pill ${priority}`}>
                                                            {priorityLabel(priority)}
                                                        </span>
                                                    </div>
                                                    <p>{item.notes}</p>
                                                </div>
                                            </div>
                                            <div className="item-meta">
                                                <span>{item.category}</span>
                                                <span>Due {formatMileage(item.dueMileage)} mi</span>
                                                <span>
                                                    {milesRemaining < 0
                                                        ? `${formatMileage(Math.abs(milesRemaining))} mi late`
                                                        : `${formatMileage(milesRemaining)} mi left`}
                                                </span>
                                                <span>{formatCurrency(item.estimatedCost)}</span>
                                            </div>
                                            <div className="item-footer">
                                                <span>
                                                    Last done {item.lastDoneDate} at{' '}
                                                    {formatMileage(item.lastDoneMileage)} mi
                                                </span>
                                                {owner && (
                                                    <button
                                                        disabled={saving}
                                                        type="button"
                                                        onClick={() => markDone(item)}
                                                    >
                                                        <CheckCircle2 size={18} />
                                                        Mark done
                                                    </button>
                                                )}
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        </section>
                    </section>

                    <section id="history" className="history-section" aria-label="Service history">
                        <div className="history-heading">
                            <div>
                                <span className="eyebrow compact">
                                    <ClipboardList size={18} />
                                    Records database
                                </span>
                                <h2>Service history</h2>
                            </div>
                            <p>{latestRecords.length} records</p>
                        </div>

                        <div className="history-list">
                            {latestRecords.map((record) => (
                                <article className={`history-card ${record.flag ?? ''}`} key={record.id}>
                                    <div className="history-topline">
                                        <div>
                                            <h3>{record.provider}</h3>
                                            <span>{record.location}</span>
                                        </div>
                                        <div className="history-date">
                                            <strong>{formatDate(record.date)}</strong>
                                            <span>{formatRecordMileage(record)}</span>
                                        </div>
                                    </div>
                                    {record.flag ? (
                                        <span className={`record-flag ${record.flag}`}>
                                            {record.flag === 'mileage_inconsistency'
                                                ? 'Mileage inconsistency'
                                                : 'Damage report'}
                                        </span>
                                    ) : null}
                                    <ul>
                                        {record.services.map((service) => (
                                            <li key={service}>{service}</li>
                                        ))}
                                    </ul>
                                    <span className="record-source">{record.source}</span>
                                </article>
                            ))}
                        </div>
                    </section>
                </>
            )}
        </main>
    );
}
