"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { semantic, typography } from "@aakruti/tokens";
import {
  Alert,
  Avatar,
  Badge,
  BottomNav,
  Button,
  Calendar,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Dialog,
  EmptyState,
  FileText,
  FilterChips,
  FormField,
  Home,
  IconButton,
  Input,
  LanguageSwitch,
  LayoutDashboard,
  Label,
  LogoMark,
  Moon,
  MoreHorizontal,
  OtpInput,
  PageHeader,
  Pagination,
  Plus,
  ProgressBar,
  ProgressDashes,
  QrCode,
  RadioGroup,
  RadioItem,
  ReceiptIndianRupee,
  Search,
  Select,
  Settings,
  Sidebar,
  StatCard,
  StatusPill,
  Stepper,
  Switch,
  Textarea,
  Users,
  Wallet,
  Wordmark,
  type DataTableColumn,
  type LinkComponent,
  type StatusTone,
} from "@aakruti/ui";

const NextLink: LinkComponent = ({ href, children, ...rest }) => (
  <Link href={href} {...rest}>
    {children}
  </Link>
);

type Props = { t: Messages; locale: Locale; otherHref: string };

type SampleRow = { id: number; name: string; tone: StatusTone; status: keyof Messages["status"]; inTime: string; worked: string };

const SAMPLE_NAMES = [
  "Anil Sharma", "Bhavna Kulkarni", "Chetan Rao", "Divya Iyer", "Farhan Shaikh", "Geeta Menon",
  "Harish Patel", "Isha Verma", "Jatin Desai", "Kiran Nair", "Lata Joshi", "Manoj Gupta",
  "Neha Saxena", "Om Prakash", "Pooja Reddy", "Rahul Bose", "Sneha Pillai", "Tarun Malhotra",
  "Usha Rani", "Vikram Chauhan", "Aarti Agarwal", "Bharat Bhatt", "Chitra Chopra", "Dinesh Dubey",
];

const STATUS_CYCLE: { tone: StatusTone; status: keyof Messages["status"] }[] = [
  { tone: "success", status: "onTime" },
  { tone: "success", status: "onTime" },
  { tone: "warning", status: "late" },
  { tone: "success", status: "onTime" },
  { tone: "danger", status: "absent" },
  { tone: "info", status: "onLeave" },
];

const PAGE_SIZE = 8;

// Full class names so Tailwind can find them.
const TEXT_SIZE: Record<keyof typeof typography.size, string> = {
  xs: "text-xs",
  sm: "text-sm",
  base: "text-base",
  md: "text-md",
  lg: "text-lg",
  xl: "text-xl",
  "2xl": "text-2xl",
  "3xl": "text-3xl",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="border-b border-border pb-2 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function Showcase({ t, locale, otherHref }: Props) {
  const [night, setNight] = useState(false);
  const [otp, setOtp] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | StatusTone>("all");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");

  const rows: SampleRow[] = useMemo(
    () =>
      SAMPLE_NAMES.map((name, i) => {
        const s = STATUS_CYCLE[i % STATUS_CYCLE.length]!;
        const here = s.tone === "success" || s.tone === "warning";
        return {
          id: i + 1,
          name,
          ...s,
          inTime: here ? (s.tone === "warning" ? "9:41" : `8:${String(45 + (i % 15)).padStart(2, "0")}`) : "—",
          worked: here ? `2h ${String(10 + i).padStart(2, "0")}m` : "—",
        };
      }),
    [],
  );

  const filtered = rows.filter(
    (r) => (filter === "all" || r.tone === filter) && r.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const pageRows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const count = (tone: StatusTone) => rows.filter((r) => r.tone === tone).length;

  const columns: DataTableColumn<SampleRow>[] = [
    {
      id: "staff",
      header: t.devUi.colStaff,
      cell: (r) => (
        <span className="flex items-center gap-3">
          <Avatar name={r.name} size="sm" />
          <span className="font-semibold">{r.name}</span>
        </span>
      ),
    },
    { id: "status", header: t.devUi.colStatus, cell: (r) => <StatusPill tone={r.tone} size="sm">{t.status[r.status]}</StatusPill> },
    { id: "in", header: t.devUi.colIn, cell: (r) => <span className="tabular-nums">{r.inTime}</span> },
    { id: "worked", header: t.devUi.colWorked, align: "right", cell: (r) => <span className="tabular-nums">{r.worked}</span> },
  ];

  const staffNav = [
    { href: "#", label: t.nav.home, icon: <Home aria-hidden />, active: true },
    { href: "#attendance", label: t.nav.attendance, icon: <Calendar aria-hidden /> },
    { href: "#leave", label: t.nav.leave, icon: <FileText aria-hidden />, badge: 1 },
    { href: "#payslips", label: t.nav.payslips, icon: <ReceiptIndianRupee aria-hidden /> },
    { href: "#more", label: t.nav.more, icon: <MoreHorizontal aria-hidden /> },
  ];

  const adminNav = [
    { href: "#", label: t.nav.today, icon: <LayoutDashboard aria-hidden />, active: true },
    { href: "#staff", label: t.nav.staff, icon: <Users aria-hidden /> },
    { href: "#leave", label: t.nav.leave, icon: <FileText aria-hidden />, badge: 3 },
    { href: "#night", label: t.nav.nightShifts, icon: <Moon aria-hidden /> },
    { href: "#salary", label: t.nav.salary, icon: <Wallet aria-hidden /> },
    { href: "#settings", label: t.nav.settings, icon: <Settings aria-hidden /> },
  ];

  const swatches = Object.entries(semantic).flatMap(([name, value]) =>
    typeof value === "string" ? [[name, value] as const] : [],
  );

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-8 sm:px-8">
      <PageHeader
        title={t.devUi.title}
        subtitle={t.devUi.subtitle}
        actions={<LanguageSwitch current={locale} otherHref={otherHref} label={t.common.switchLanguage} linkComponent={NextLink} />}
      />

      <Section title={t.devUi.tokens}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {swatches.map(([name, value]) => (
            <div key={name} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-2.5">
              <span className="size-9 shrink-0 rounded-md border border-border" style={{ background: value }} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-xs font-semibold">{name}</span>
                <span className="text-xs text-text-muted uppercase">{value}</span>
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t.devUi.typography}>
        <div className="flex flex-col gap-2">
          {(Object.keys(typography.size) as (keyof typeof typography.size)[]).reverse().map((size) => (
            <p key={size} className={`${TEXT_SIZE[size]} font-semibold`}>
              <span className="mr-3 inline-block w-12 text-xs font-normal text-text-muted">{size}</span>
              {t.devUi.workedToday} · 7h 45m
            </p>
          ))}
        </div>
      </Section>

      <Section title={t.devUi.buttons}>
        <div className="flex flex-wrap items-center gap-3">
          <Button>{t.common.save}</Button>
          <Button variant="secondary">{t.common.cancel}</Button>
          <Button variant="inverse">{t.common.review}</Button>
          <Button variant="ghost">{t.common.previous}</Button>
          <Button variant="success">{t.common.approve}</Button>
          <Button variant="danger">{t.common.reject}</Button>
          <Button loading>{t.common.loading}</Button>
          <Button disabled>{t.common.confirm}</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" leadingIcon={<Plus className="size-4" aria-hidden />}>{t.nav.staff}</Button>
          <Button size="md">{t.common.save}</Button>
          <Button size="lg" leadingIcon={<QrCode className="size-5" aria-hidden />}>{t.auth.signIn}</Button>
          <IconButton aria-label={t.common.search} icon={<Search className="size-5" aria-hidden />} />
          <IconButton variant="ghost" aria-label={t.nav.settings} icon={<Settings className="size-5" aria-hidden />} />
        </div>
        <div className="max-w-sm">
          <Button size="lg" fullWidth leadingIcon={<QrCode className="size-5" aria-hidden />}>
            {t.auth.signIn}
          </Button>
        </div>
      </Section>

      <Section title={t.devUi.forms}>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label={t.devUi.sampleName} hint={t.devUi.sampleNameHint}>
            <Input placeholder="Prerna" />
          </FormField>
          <FormField label={t.devUi.samplePhone} error={t.devUi.samplePhoneError}>
            <Input inputMode="tel" defaultValue="98765" />
          </FormField>
          <FormField label={t.common.search}>
            <Input leadingIcon={<Search className="size-4" aria-hidden />} placeholder={t.common.search} />
          </FormField>
          <FormField label={t.devUi.sampleRole}>
            <Select
              defaultValue="staff"
              options={[
                { value: "staff", label: t.nav.staff },
                { value: "admin", label: t.nav.admin },
              ]}
            />
          </FormField>
          <FormField label={t.devUi.sampleNotes} labelSuffix={t.common.optional} className="sm:col-span-2">
            <Textarea rows={3} />
          </FormField>
        </div>
        <div className="flex max-w-md flex-col gap-2.5">
          <Label htmlFor="demo-otp">{t.security.verificationCode}</Label>
          <OtpInput id="demo-otp" value={otp} onChange={setOtp} />
        </div>
        <Card className="flex items-center gap-3.5 p-4 sm:max-w-md">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-status-night-bg text-status-night">
            <Moon className="size-5" aria-hidden />
          </span>
          <span className="flex flex-1 flex-col">
            <Label htmlFor="night">{t.devUi.nightToggle}</Label>
            <span className="text-xs text-text-muted">{t.devUi.nightToggleHint}</span>
          </span>
          <Switch id="night" tone="night" checked={night} onCheckedChange={setNight} />
        </Card>
        <div className="flex flex-wrap items-center gap-8">
          <label className="flex items-center gap-3 text-sm">
            <Checkbox defaultChecked /> {t.devUi.remember}
          </label>
          <RadioGroup defaultValue="full" className="flex-row gap-6" aria-label={t.nav.leave}>
            <label className="flex items-center gap-2.5 text-sm">
              <RadioItem value="full" /> 1
            </label>
            <label className="flex items-center gap-2.5 text-sm">
              <RadioItem value="half" /> ½
            </label>
          </RadioGroup>
        </div>
      </Section>

      <Section title={t.devUi.status}>
        <div className="flex flex-wrap gap-2.5">
          <StatusPill tone="success">{t.status.onTime}</StatusPill>
          <StatusPill tone="warning">{t.status.late}</StatusPill>
          <StatusPill tone="danger">{t.status.absent}</StatusPill>
          <StatusPill tone="info">{t.status.onLeave}</StatusPill>
          <StatusPill tone="night">{t.status.nightShift}</StatusPill>
          <StatusPill tone="warning" dot={false}>{t.status.flagged}</StatusPill>
          <StatusPill tone="success" size="sm">{t.status.present}</StatusPill>
        </div>
        <div className="flex items-center gap-4">
          <Avatar name="Prerna" size="sm" />
          <Avatar name="Anil Sharma" />
          <Avatar name="Divya Iyer" size="lg" />
          <Badge>5</Badge>
          <Badge variant="soft" size="md">12</Badge>
          <Badge variant="neutral">0</Badge>
        </div>
      </Section>

      <Section title={t.devUi.cards}>
        <div className="grid grid-cols-4 gap-2 sm:max-w-md">
          <StatCard value="17" label={t.status.present} />
          <StatCard value="2/3" label={t.status.late} tone="warning" />
          <StatCard value="0/3" label={t.status.absent} />
          <StatCard value="4" label={t.nav.leave} tone="info" />
        </div>
        <Card className="sm:max-w-md">
          <CardHeader>
            <CardTitle>{t.devUi.workedToday}</CardTitle>
            <StatusPill tone="success">{t.status.onTime}</StatusPill>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <span className="text-3xl font-extrabold">2h 38m</span>
            <ProgressBar value={34} label={t.devUi.workedToday} />
          </CardContent>
          <CardFooter>
            <Button fullWidth size="lg" leadingIcon={<QrCode className="size-5" aria-hidden />}>
              {t.auth.signIn}
            </Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title={t.devUi.feedback}>
        <div className="flex flex-col gap-3 sm:max-w-xl">
          <Alert tone="info">{t.devUi.alertInfo}</Alert>
          <Alert tone="warning">{t.devUi.alertWarning}</Alert>
          <Alert tone="danger" title={t.status.flagged}>{t.devUi.alertDanger}</Alert>
          <Alert tone="success">{t.devUi.alertSuccess}</Alert>
        </div>
        <Card className="sm:max-w-xl">
          <EmptyState
            icon={<FileText className="size-6" aria-hidden />}
            title={t.devUi.emptyTitle}
            description={t.devUi.emptyBody}
          />
        </Card>
      </Section>

      <Section title={t.devUi.overlays}>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>{t.devUi.openDialog}</Button>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>{t.devUi.openConfirm}</Button>
        </div>
        <Dialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          title={t.devUi.dialogTitle}
          description={t.devUi.dialogBody}
          closeLabel={t.common.close}
          variant="sheet"
          footer={
            <>
              <Button variant="secondary" onClick={() => setDialogOpen(false)}>{t.common.cancel}</Button>
              <Button onClick={() => setDialogOpen(false)}>{t.common.save}</Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            {SAMPLE_NAMES.slice(0, 4).map((n) => (
              <label key={n} className="flex items-center gap-3 text-sm">
                <Checkbox /> {n}
              </label>
            ))}
          </div>
        </Dialog>
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={t.devUi.confirmTitle}
          description={t.devUi.confirmBody}
          confirmLabel={t.common.reject}
          cancelLabel={t.common.cancel}
          closeLabel={t.common.close}
          tone="danger"
          onConfirm={() => setConfirmOpen(false)}
        />
      </Section>

      <Section title={t.devUi.table}>
        <FilterChips
          label={t.devUi.filterLabel}
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
          chips={[
            { value: "all", label: t.nav.staff, count: rows.length },
            { value: "success", label: t.status.onTime, count: count("success"), tone: "success" },
            { value: "warning", label: t.status.late, count: count("warning"), tone: "warning" },
            { value: "danger", label: t.status.absent, count: count("danger"), tone: "danger" },
            { value: "info", label: t.status.onLeave, count: count("info"), tone: "info" },
          ]}
        />
        <DataTable
          caption={t.devUi.staffToday}
          columns={columns}
          rows={pageRows}
          rowKey={(r) => r.id}
          minWidth={560}
          toolbar={
            <>
              <h3 className="text-md font-bold">{t.devUi.staffToday}</h3>
              <div className="w-full sm:w-64">
                <Input
                  aria-label={t.common.search}
                  leadingIcon={<Search className="size-4" aria-hidden />}
                  placeholder={t.common.search}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </>
          }
          empty={<EmptyState title={t.common.noResults} />}
          footer={
            <>
              <span className="tabular-nums">
                {filtered.length > 0 &&
                  format(t.common.showing, {
                    from: (current - 1) * PAGE_SIZE + 1,
                    to: (current - 1) * PAGE_SIZE + pageRows.length,
                    total: filtered.length,
                  })}
              </span>
              <Pagination
                page={current}
                pageCount={pageCount}
                onPageChange={setPage}
                labels={{
                  previous: t.common.previous,
                  next: t.common.next,
                  nav: t.common.pages,
                  page: (n) => format(t.common.page, { n }),
                }}
              />
            </>
          }
        />
      </Section>

      <Section title={t.devUi.navigation}>
        <Card className="flex flex-col gap-5 p-5">
          <div className="flex gap-6">
            {[0, 1, 2].map((step) => (
              <ProgressDashes key={step} total={3} current={step} label={format(t.security.stepOf, { n: step + 1, total: 3 })} />
            ))}
          </div>
          {[0, 1, 2].map((step) => (
            <Stepper
              key={step}
              label={t.security.progress}
              current={step}
              steps={[t.security.stepInstall, t.security.stepScan, t.security.stepBackup]}
            />
          ))}
        </Card>
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <Sidebar
            className="min-h-96 rounded-xl"
            label={t.nav.admin}
            items={adminNav}
            linkComponent={NextLink}
            brand={
              <span className="flex items-center gap-2.5">
                <LogoMark size={36} tone="gold" />
                <Wordmark tone="light" subtitle={t.app.company.toUpperCase()} />
              </span>
            }
          />
          <div className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-border">
            <div className="flex h-40 items-center justify-center bg-background text-sm text-text-muted">390 × 844</div>
            <BottomNav label={t.nav.main} items={staffNav} linkComponent={NextLink} />
          </div>
        </div>
      </Section>
    </main>
  );
}
