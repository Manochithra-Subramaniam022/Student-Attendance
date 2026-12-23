import React, { useMemo } from 'react';
import {
  CalendarCheck,
  BookOpen,
  Award,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Layers,
  ArrowRight,
  ChevronRight,
  Plus,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useApp } from '../context/AppContext';
import type { MarkRecord, Semester } from '../types/models';
import type { SubjectWithStats } from '../hooks/useAcademicData';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';

interface DashboardPageProps {
  activeSemester: Semester | null;
  subjectsWithStats: SubjectWithStats[];
  marksRecords: MarkRecord[];
  dashboardSummary: {
    overallPercentage: number;
    totalConducted: number;
    totalAttended: number;
    totalAbsent: number;
    totalSubjects: number;
    subjectsBelowTarget: number;
  };
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  activeSemester,
  subjectsWithStats,
  marksRecords,
  dashboardSummary,
}) => {
  const { navigateTo, settings } = useApp();

  const recentMarks = useMemo(() => {
    const subMap = new Map(subjectsWithStats.map((s) => [s.subject.id, s.subject]));
    return [...marksRecords]
      .sort((a, b) => b.examDate.localeCompare(a.examDate))
      .slice(0, 5)
      .map((m) => ({
        mark: m,
        subjectName: subMap.get(m.subjectId)?.name ?? 'Subject',
        percentage: (m.score / m.maxScore) * 100,
      }));
  }, [marksRecords, subjectsWithStats]);

  const subjectMarksOverview = useMemo(() => {
    return subjectsWithStats
      .filter((s) => s.marks.length > 0)
      .map((s) => {
        const avg =
          s.marks.reduce((acc, m) => acc + (m.score / m.maxScore) * 100, 0) / s.marks.length;
        return {
          name: s.subject.code || s.subject.name.slice(0, 12),
          average: Number(avg.toFixed(1)),
        };
      });
  }, [subjectsWithStats]);

  if (!activeSemester) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Welcome to mano's tracker. All your data is stored privately on this device.
          </p>
        </div>
        <EmptyState
          icon={Layers}
          title="Get started by creating a semester"
          description="Create your current semester (e.g., Fall 2026) to add subjects, track attendance, and record external marks."
          actionLabel="Create Semester"
          onAction={() => navigateTo('semesters')}
        />
      </div>
    );
  }

  const pieData =
    dashboardSummary.totalConducted > 0
      ? [
          { name: 'Attended', value: dashboardSummary.totalAttended },
          { name: 'Absent', value: dashboardSummary.totalAbsent },
        ]
      : [{ name: 'No Classes', value: 1 }];

  const pieColors =
    dashboardSummary.totalConducted > 0 ? ['#7c3aed', '#e4e4e7'] : ['#e4e4e7'];

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Academic Overview
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {activeSemester.name} · Target attendance: {settings.attendanceTarget}%
          </p>
        </div>

        <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <button
            type="button"
            onClick={() => navigateTo('attendance')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-2.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-violet-700 sm:px-3"
          >
            <CalendarCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Attendance</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('subjects')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 sm:px-3 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Subjects</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('marks')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 sm:px-3 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Award className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Marks</span>
          </button>
        </div>
      </div>

      {/* Stat Cards: Compact mobile-first layout, 6-column on desktop */}
      <div className="space-y-2.5 sm:hidden">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Overall Attendance
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-violet-600 tabular-nums dark:text-violet-400">
              {dashboardSummary.totalConducted > 0
                ? `${dashboardSummary.overallPercentage.toFixed(1)}%`
                : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
            <p className="flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              <AlertTriangle className="h-3 w-3 text-amber-500" />
              Below {settings.attendanceTarget}%
            </p>
            <p
              className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${
                dashboardSummary.subjectsBelowTarget > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-zinc-900 dark:text-zinc-100'
              }`}
            >
              {dashboardSummary.subjectsBelowTarget}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          <div className="rounded-xl border border-zinc-200/90 bg-white px-2.5 py-2.5 text-center shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Conducted</p>
            <p className="mt-0.5 text-sm font-bold text-zinc-900 tabular-nums dark:text-zinc-100">
              {dashboardSummary.totalConducted}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200/90 bg-white px-2.5 py-2.5 text-center shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Attended</p>
            <p className="mt-0.5 text-sm font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
              {dashboardSummary.totalAttended}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200/90 bg-white px-2.5 py-2.5 text-center shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Absent</p>
            <p className="mt-0.5 text-sm font-bold text-zinc-900 tabular-nums dark:text-zinc-100">
              {dashboardSummary.totalAbsent}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200/90 bg-white px-2.5 py-2.5 text-center shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Subjects</p>
            <p className="mt-0.5 text-sm font-bold text-zinc-900 tabular-nums dark:text-zinc-100">
              {dashboardSummary.totalSubjects}
            </p>
          </div>
        </div>
      </div>

      {/* Desktop 6 Stat Cards */}
      <div className="hidden gap-3 sm:grid sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Overall</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-violet-600 tabular-nums dark:text-violet-400">
            {dashboardSummary.totalConducted > 0
              ? `${dashboardSummary.overallPercentage.toFixed(1)}%`
              : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Conducted</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 tabular-nums dark:text-zinc-100">
            {dashboardSummary.totalConducted}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
          <p className="flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            Attended
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400">
            {dashboardSummary.totalAttended}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
          <p className="flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            <XCircle className="h-3 w-3 text-red-500" />
            Absent
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 tabular-nums dark:text-zinc-100">
            {dashboardSummary.totalAbsent}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Subjects</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 tabular-nums dark:text-zinc-100">
            {dashboardSummary.totalSubjects}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-zinc-900">
          <p className="flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            <AlertTriangle className="h-3 w-3 text-amber-500" />
            Below {settings.attendanceTarget}%
          </p>
          <p
            className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${
              dashboardSummary.subjectsBelowTarget > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-zinc-900 dark:text-zinc-100'
            }`}
          >
            {dashboardSummary.subjectsBelowTarget}
          </p>
        </div>
      </div>

      {subjectsWithStats.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No subjects in this semester yet"
          description="Add your subjects to start tracking attendance progress and external examination marks."
          actionLabel="Add Subject"
          onAction={() => navigateTo('subjects')}
        />
      ) : (
        <>
          {/* Circular Chart + Subject Progress Bars */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Overall Attendance Ring */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-4 dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="self-start text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Overall Attendance
              </h2>
              <div className="relative mt-2 h-48 w-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      innerRadius={62}
                      outerRadius={82}
                      startAngle={90}
                      endAngle={-270}
                      stroke="none"
                    >
                      {pieData.map((_, idx) => (
                        <Cell key={idx} fill={pieColors[idx % pieColors.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                    {dashboardSummary.totalConducted > 0
                      ? `${dashboardSummary.overallPercentage.toFixed(1)}%`
                      : '—'}
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    {dashboardSummary.totalAttended}/{dashboardSummary.totalConducted} classes
                  </span>
                </div>
              </div>
              {dashboardSummary.subjectsBelowTarget > 0 ? (
                <p className="mt-1 text-center text-xs font-medium text-red-600 dark:text-red-400">
                  {dashboardSummary.subjectsBelowTarget} subject(s) below {settings.attendanceTarget}%
                </p>
              ) : dashboardSummary.totalConducted > 0 ? (
                <p className="mt-1 text-center text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  All subjects meet your {settings.attendanceTarget}% target
                </p>
              ) : (
                <p className="mt-1 text-center text-xs text-zinc-400">No classes logged yet</p>
              )}
            </div>

            {/* Subject-wise Progress */}
            <div className="rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-8 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Subject-wise Attendance
                </h2>
                <button
                  type="button"
                  onClick={() => navigateTo('attendance')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline dark:text-violet-400"
                >
                  Details
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>

              <div className="space-y-2.5">
                {subjectsWithStats.map(({ subject, stats }) => (
                  <div
                    key={subject.id}
                    onClick={() => navigateTo('subjects', subject.id!)}
                    className="group cursor-pointer rounded-xl border border-zinc-100 p-3 transition-all hover:border-violet-200 hover:bg-zinc-50/80 active:bg-zinc-100 dark:border-zinc-800/80 dark:hover:border-violet-800/60 dark:hover:bg-zinc-800/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-900 group-hover:text-violet-700 dark:text-zinc-100 dark:group-hover:text-violet-400">
                          {subject.name}
                        </span>
                        <StatusBadge level={stats.statusLevel} />
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-zinc-500 tabular-nums dark:text-zinc-400">
                          {stats.totalAttended}/{stats.totalConducted}
                        </span>
                        <span className="w-12 text-right font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {stats.totalConducted > 0 ? `${stats.percentage.toFixed(1)}%` : '—'}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-zinc-300 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-500 dark:text-zinc-600" />
                      </div>
                    </div>

                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className={`h-full rounded-full transition-all ${
                          stats.statusLevel === 'danger'
                            ? 'bg-red-500'
                            : stats.statusLevel === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, stats.percentage)}%` }}
                      />
                    </div>

                    {stats.totalConducted > 0 && (
                      <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {stats.statusLevel === 'danger'
                          ? stats.classesNeeded === null
                            ? '100% target unreachable'
                            : `Need ${stats.classesNeeded} consecutive class${
                                stats.classesNeeded === 1 ? '' : 'es'
                              } to reach ${settings.attendanceTarget}%`
                          : `Can miss up to ${stats.maxMissable} class${
                              stats.maxMissable === 1 ? '' : 'es'
                            }`}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Academic Performance & Recent External Marks */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Academic Performance Overview
                </h2>
                <button
                  type="button"
                  onClick={() => navigateTo('marks')}
                  className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400"
                >
                  View Marks
                </button>
              </div>
              {subjectMarksOverview.length === 0 ? (
                <p className="py-12 text-center text-xs text-zinc-400">
                  Record external marks to see subject averages here.
                </p>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={subjectMarksOverview}
                      margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#71717a' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#71717a' }} />
                      <Tooltip
                        formatter={(val: number) => [`${val}%`, 'Average']}
                        contentStyle={{ borderRadius: '0.5rem', fontSize: '12px' }}
                      />
                      <Bar dataKey="average" fill="#8b5cf6" radius={[6, 6, 0, 0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Recent External Marks
                </h2>
                <button
                  type="button"
                  onClick={() => navigateTo('marks')}
                  className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400"
                >
                  Manage
                </button>
              </div>
              {recentMarks.length === 0 ? (
                <p className="py-12 text-center text-xs text-zinc-400">
                  No external examination marks recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {recentMarks.map(({ mark, subjectName, percentage }) => (
                    <div
                      key={mark.id}
                      className="flex items-center justify-between rounded-lg border border-zinc-100 px-3 py-2.5 text-xs dark:border-zinc-800"
                    >
                      <div>
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">
                          {mark.examName}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {subjectName} · {mark.examDate || 'No date'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {mark.score} / {mark.maxScore}
                        </p>
                        <p className="text-[11px] font-medium text-violet-600 dark:text-violet-400">
                          {percentage.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
