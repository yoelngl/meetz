import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Shell from "@/components/layout/Shell";
import ProtectedRoute from "@/components/layout/ProtectedRoute";
import LoginPage from "@/pages/auth/LoginPage";
import RegisterPage from "@/pages/auth/RegisterPage";
import DashboardPage from "@/pages/dashboard/DashboardPage";
import MeetingListPage from "@/pages/meetings/MeetingListPage";
import MeetingCreatePage from "@/pages/meetings/MeetingCreatePage";
import MeetingDetailPage from "@/pages/meetings/MeetingDetailPage";
import RoomBookingPage from "@/pages/rooms/RoomBookingPage";
import CalendarPage from "@/pages/calendar/CalendarPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* public */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* protected */}
        <Route element={<ProtectedRoute />}>
          <Route element={<Shell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/meetings" element={<MeetingListPage />} />
            <Route path="/meetings/new" element={<MeetingCreatePage />} />
            <Route path="/meetings/:id" element={<MeetingDetailPage />} />
            <Route path="/rooms" element={<RoomBookingPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
