import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { useAcademicData } from './hooks/useAcademicData';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/common/ToastContainer';
import { DashboardPage } from './pages/DashboardPage';
import { AttendancePage } from './pages/AttendancePage';
import { SubjectsPage } from './pages/SubjectsPage';
import { MarksPage } from './pages/MarksPage';
import { FacultyPage } from './pages/FacultyPage';
import { SemestersPage } from './pages/SemestersPage';
import { SettingsPage } from './pages/SettingsPage';
import { ExpensesPage } from './pages/ExpensesPage';

const AppContent: React.FC = () => {
  const { activeTab } = useApp();
  const {
    semesters,
    activeSemester,
    subjects,
    facultyList,
    attendanceRecords,
    marksRecords,
    expenses,
    subjectsWithStats,
    dashboardSummary,
  } = useAcademicData();

  return (
    <AppShell semesters={semesters} activeSemester={activeSemester}>
      {activeTab === 'dashboard' && (
        <DashboardPage
          activeSemester={activeSemester}
          subjectsWithStats={subjectsWithStats}
          marksRecords={marksRecords}
          dashboardSummary={dashboardSummary}
        />
      )}
      {activeTab === 'attendance' && (
        <AttendancePage
          activeSemester={activeSemester}
          subjectsWithStats={subjectsWithStats}
          attendanceRecords={attendanceRecords}
        />
      )}
      {activeTab === 'subjects' && (
        <SubjectsPage
          activeSemester={activeSemester}
          subjectsWithStats={subjectsWithStats}
          facultyList={facultyList}
        />
      )}
      {activeTab === 'expenses' && <ExpensesPage expenses={expenses} />}
      {activeTab === 'marks' && (
        <MarksPage
          activeSemester={activeSemester}
          subjects={subjects}
          marksRecords={marksRecords}
        />
      )}
      {activeTab === 'faculty' && (
        <FacultyPage
          activeSemester={activeSemester}
          facultyList={facultyList}
          subjects={subjects}
        />
      )}
      {activeTab === 'semesters' && (
        <SemestersPage
          semesters={semesters}
          subjectsWithStats={subjectsWithStats}
          facultyList={facultyList}
        />
      )}
      {activeTab === 'settings' && <SettingsPage />}
      <ToastContainer />
    </AppShell>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
};

export default App;
