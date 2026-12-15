import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { SocketProvider } from './context/SocketContext';
import { WorkspaceProvider } from './context/WorkspaceContext';
import AppLayout from './components/layout/AppLayout';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import RegisterPage from './pages/RegisterPage';
import ProfileSetupPage from './pages/ProfileSetupPage';
import DashboardPage from './pages/DashboardPage';
import PersonalConversationsPage from './pages/PersonalConversationsPage';
import GroupConversationsPage from './pages/GroupConversationsPage';
import CreateGroupPage from './pages/CreateGroupPage';
import TeamWorkspacePage from './pages/TeamWorkspacePage';
import CreateTeamPage from './pages/CreateTeamPage';
import TeamMembersPage from './pages/TeamMembersPage';
import TeamInvitationsPage from './pages/TeamInvitationsPage';
import InvitationAcceptPage from './pages/InvitationAcceptPage';
import TextChannelPage from './pages/TextChannelPage';
import VoiceChannelPage from './pages/VoiceChannelPage';
import CallInterfacePage from './pages/CallInterfacePage';
import NotificationCenterPage from './pages/NotificationCenterPage';
import VoiceInboxPage from './pages/VoiceInboxPage';
import UserSettingsPage from './pages/UserSettingsPage';
import SecuritySettingsPage from './pages/SecuritySettingsPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Loading Kord...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function LandingRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-sm text-slate-500">
        Loading Kord...
      </div>
    );
  }
  if (user) return <Navigate to="/app" replace />;
  return <LandingPage />;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/app" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <WorkspaceProvider>
              <Routes>
                <Route path="/" element={<LandingRoute />} />
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <LoginPage />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  path="/forgot-password"
                  element={
                    <PublicOnlyRoute>
                      <ForgotPasswordPage />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  path="/reset-password"
                  element={
                    <PublicOnlyRoute>
                      <ResetPasswordPage />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <PublicOnlyRoute>
                      <RegisterPage />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  path="/setup-profile"
                  element={
                    <ProtectedRoute>
                      <ProfileSetupPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/invite/:token" element={<InvitationAcceptPage />} />

                <Route
                  path="/app"
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<DashboardPage />} />
                  <Route path="dm" element={<PersonalConversationsPage />} />
                  <Route path="dm/:conversationId" element={<PersonalConversationsPage />} />
                  <Route path="groups" element={<GroupConversationsPage />} />
                  <Route path="groups/new" element={<CreateGroupPage />} />
                  <Route path="groups/:groupId" element={<GroupConversationsPage />} />
                  <Route path="teams/new" element={<CreateTeamPage />} />
                  <Route path="teams/:teamId" element={<TeamWorkspacePage />} />
                  <Route path="teams/:teamId/members" element={<TeamMembersPage />} />
                  <Route path="teams/:teamId/invitations" element={<TeamInvitationsPage />} />
                  <Route path="teams/:teamId/channels/:channelId" element={<TextChannelPage />} />
                  <Route path="teams/:teamId/voice/:channelId" element={<VoiceChannelPage />} />
                  <Route path="calls" element={<CallInterfacePage />} />
                  <Route path="call/:callId" element={<CallInterfacePage />} />
                  <Route path="notifications" element={<NotificationCenterPage />} />
                  <Route path="voice" element={<VoiceInboxPage />} />
                  <Route path="settings" element={<UserSettingsPage />} />
                  <Route path="settings/security" element={<SecuritySettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/app" replace />} />
              </Routes>
            </WorkspaceProvider>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
