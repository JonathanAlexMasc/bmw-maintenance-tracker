'use client';
import { useState, useRef, FormEvent } from 'react';
import {
    ArrowLeft,
    ArrowRight,
    Gauge,
    Pencil,
    X,
    Cog,
    GitFork,
    Maximize2,
    Github,
    LogOut,
    Menu,
} from 'lucide-react';
import type { Vehicle, ServiceRecord } from '@/lib/maintenance';
const photos = [
    ['forest', 'Metallic green 325i on a wooded road', 'Under the canopy'],
    ['night', 'Front of the E90 under the parking lot lights', 'After hours'],
    ['cockpit', 'BMW steering wheel and analog gauges', 'Behind the wheel'],
    ['garage-side', 'Passenger side of the green 325i in a garage', 'Side profile', '50% 60%'],
    ['rain-angle', 'Rear three-quarter view with rain on the paint', 'Rain on metallic green', '50% 56%'],
    ['rain-front', 'The 325i facing the camera in the rain', 'Head on', '50% 66%'],
    ['rain-grille', 'Raindrops on the hood above the kidney grilles', 'Grille detail', '50% 70%'],
    ['rain-rear', 'Rear of the 325i on wet pavement', 'After the rain', '50% 63%'],
    ['garage-rear', 'Rear view of the parked sedan in the garage', 'Back in the garage', '50% 65%'],
    ['garage-detail', 'Close view of the trunk badge and tail lights', '325i badge', '50% 55%'],
    ['mini-front', 'Painted BMW roundel on a green model car', 'In miniature', '50% 40%'],
    ['mini-side', 'Side profile of the hand-painted green model', 'Miniature profile', '50% 27%'],
    ['mini-rear', 'Painted tail lights and M badge on the model', 'Miniature tail lights', '50% 60%'],
    ['pump-lights', 'Front view of the 325i beside a fuel pump at night', 'Midnight fill-up', '50% 68%'],
    ['fern-road', 'BMW facing the camera between rows of ferns', 'Forest lane', '50% 92%'],
    ['sunny-bend', 'Rear view of the 325i on a sunny wooded bend', 'Summer turnout', '50% 77%'],
    ['brake-lights', 'Red brake lights glowing on a shaded gravel road', 'In the shade', '50% 97%'],
    ['red-canopy', 'BMW under the red edge of a gas station canopy', 'Under the lights', '50% 78%'],
    ['forest-curve', 'Rear three-quarter view of the E90 on a forest curve', 'Gravel bend', '50% 99%'],
    ['coast-view', 'Rear of the BMW with water visible through the trees', 'Coastal overlook', '50% 72%'],
];
const miles = (n: number) => n.toLocaleString('en-US');
type Props = {
    owner: boolean;
    vehicle: Vehicle;
    records: ServiceRecord[];
    onSave: (record: ServiceRecord) => void;
    failed: boolean;
};

export default function Showcase({ owner, vehicle, records, onSave, failed }: Props) {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuToggle = useRef<HTMLButtonElement>(null);
    const [index, select] = useState(0);
    const [value, change] = useState('');
    const [error, report] = useState('');
    const [busy, setBusy] = useState(false);
    const editor = useRef<HTMLDialogElement>(null);
    const gallery = useRef<HTMLDialogElement>(null);
    const [file, alt, title, backgroundPosition] = photos[index];
    const previous = vehicle.currentMileage;
    const invalid = value !== '' && (!/^\d{1,7}$/.test(value) || Number(value) <= previous);
    const readings = records
        .filter((r) => r.id.startsWith('odometer:'))
        .sort((a, b) => b.id.localeCompare(a.id));
    const source = '/e90/' + file + '.webp';
    function movePhoto(step: number) {
        select((current) => (current + step + photos.length) % photos.length);
    }
    function controls() {
        return (
            <div className="controls">
                <button aria-label="Previous photo" onClick={() => movePhoto(-1)}>
                    <ArrowLeft />
                </button>
                <span aria-live="polite">
                    {String(index + 1).padStart(2, '0')} / {photos.length}
                </span>
                <button aria-label="Next photo" onClick={() => movePhoto(1)}>
                    <ArrowRight />
                </button>
            </div>
        );
    }
    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (invalid || busy || !value) return;

        setBusy(true);
        report('');
        try {
            const res = await fetch('/api/v1/garage', {
                method: 'PATCH',
                headers: { 'X-Garage-Action': '1', 'Content-Type': 'application/json' },
                body: JSON.stringify({ vin: vehicle.vin, previous, mileage: Number(value) }),
            });
            const data = await res.json();
            if (!res.ok) {
                report(data.error);
                return;
            }
            onSave(data.record);
            editor.current?.close();
        } catch {
            report('Connection interrupted. Refresh to verify the reading.');
        } finally {
            setBusy(false);
        }
    }
    return (
        <>
            <header>
                <nav
                    aria-label="Garage"
                    onKeyDown={(event) => {
                        if (event.key === 'Escape' && menuOpen) {
                            setMenuOpen(false);
                            menuToggle.current?.focus();
                        }
                    }}
                >
                    <a className="brand" href="#garage" onClick={() => setMenuOpen(false)}>
                        <i />
                        E90 Garage
                    </a>
                    <button
                        className="nav-toggle"
                        type="button"
                        ref={menuToggle}
                        aria-expanded={menuOpen}
                        aria-controls="section-links"
                        aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
                        onClick={() => setMenuOpen(!menuOpen)}
                    >
                        {menuOpen ? <X size={21} /> : <Menu size={21} />}
                    </button>
                    <div id="section-links" className={menuOpen ? 'nav-links expanded' : 'nav-links'}>
                        <a href="#plan" onClick={() => setMenuOpen(false)}>
                            Maintenance
                        </a>
                        <a href="#history" onClick={() => setMenuOpen(false)}>
                            History
                        </a>
                    </div>
                    {owner ? (
                        <button
                            className="account logout"
                            onClick={async () => {
                                try {
                                    const res = await fetch('/api/owner', {
                                        method: 'POST',
                                        headers: { 'X-Garage-Action': '1' },
                                    });
                                    if (!res.ok) throw new Error();
                                    location.reload();
                                } catch {
                                    alert('Sign-out failed. Retry before leaving this device.');
                                }
                            }}
                        >
                            <LogOut size={17} aria-hidden="true" /> Sign out
                        </button>
                    ) : (
                        <a
                            className="account owner-link"
                            href="/api/owner?start=1"
                            aria-label="Sign in with GitHub as owner"
                        >
                            <Github size={17} aria-hidden="true" /> Sign in
                        </a>
                    )}
                </nav>
            </header>
            <section className="hero">
                <div
                    className={'scene ' + file}
                    role="img"
                    aria-label={alt}
                    style={{ backgroundPosition, backgroundImage: 'url(' + source + ')' }}
                />
                <div className="intro">
                    <div className="tag">2006 BMW &nbsp; / &nbsp; 3 SERIES</div>
                    <h1>
                        325<em>i</em>
                    </h1>
                    <div className="paint">
                        <b />
                        Metallic Green <span>·</span> E90 Sedan
                    </div>
                    <div className="odo">
                        <Gauge />
                        {vehicle.vin ? miles(previous) : '—'} <small>mi</small>
                    </div>
                    {vehicle.vin ? (
                        owner && (
                            <button className="accent" onClick={() => editor.current?.showModal()}>
                                <Pencil size={16} /> Update mileage
                            </button>
                        )
                    ) : failed ? (
                        <button onClick={() => location.reload()}>Retry loading garage</button>
                    ) : (
                        <span>Loading garage…</span>
                    )}
                </div>
                <div className="gallery-bar">
                    <button aria-label="Expand photo" onClick={() => gallery.current?.showModal()}>
                        <Maximize2 size={18} />
                    </button>
                    {controls()}
                </div>
            </section>
            <section className="specs">
                <div>
                    <Cog />
                    <span>
                        Engine<strong>N52 inline-six</strong>
                    </span>
                </div>
                <div>
                    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M5 5v22M16 5v22M27 5v22M5 16h22" />
                        {[5, 16, 27].map((x) => (
                            <g key={x}>
                                <circle cx={x} cy="5" r="2" />
                                <circle cx={x} cy="27" r="2" />
                            </g>
                        ))}
                    </svg>
                    <span>
                        Gearbox<strong>6-speed manual</strong>
                    </span>
                </div>
                <div>
                    <GitFork />
                    <span>
                        Drivetrain<strong>Rear-wheel drive</strong>
                    </span>
                </div>
                <div>
                    <Gauge />
                    <span>
                        Displacement
                        <strong>
                            3.0 L <small>· Naturally aspirated</small>
                        </strong>
                    </span>
                </div>
            </section>
            <dialog
                ref={gallery}
                className="viewer"
                aria-label="Car photos"
                onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') movePhoto(-1);
                    if (e.key === 'ArrowRight') movePhoto(1);
                }}
            >
                <button className="close" aria-label="Close gallery" onClick={() => gallery.current?.close()}>
                    <X />
                </button>
                <div role="img" aria-label={alt} style={{ backgroundImage: 'url(' + source + ')' }} />
                <footer>
                    {title}
                    {controls()}
                </footer>
            </dialog>
            {owner && (
                <dialog
                    ref={editor}
                    aria-label="Update mileage"
                    onCancel={(e) => {
                        if (busy) e.preventDefault();
                    }}
                    onClose={() => {
                        editor.current?.querySelector('form')?.reset();
                        change('');
                        report('');
                    }}
                >
                    <button
                        className="close"
                        disabled={busy}
                        aria-label="Close"
                        onClick={() => editor.current?.close()}
                    >
                        <X />
                    </button>
                    <h2>Update mileage</h2>
                    <p>
                        {miles(previous)} mi · {vehicle.currentMileageSource}
                    </p>
                    <form onSubmit={save}>
                        <label>
                            New odometer reading (mi)
                            <input
                                required
                                inputMode="numeric"
                                maxLength={9}
                                value={value}
                                onChange={(e) => change(e.target.value.replace(/,/g, ''))}
                            />
                        </label>
                        {invalid && (
                            <p role="alert">Enter whole miles above {miles(previous)} (up to 7 digits).</p>
                        )}
                        {error && <p role="alert">{error}</p>}
                        <button className="accent" disabled={invalid || busy || !value}>
                            {busy ? 'Saving…' : 'Save reading'}
                        </button>
                    </form>
                    <h3>Mileage history</h3>
                    {readings.length ? (
                        readings.map((r) => (
                            <footer key={r.id}>
                                {new Date(r.id.slice(9)).toLocaleString('en-US')}
                                <strong>{miles(r.mileage!)} mi</strong>
                            </footer>
                        ))
                    ) : (
                        <p>No owner updates yet.</p>
                    )}
                </dialog>
            )}
        </>
    );
}
