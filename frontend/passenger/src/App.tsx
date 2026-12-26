import React from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/common/Navbar';
import Footer from './components/common/Footer';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LandingPage from './pages/LandingPage';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import OtpVerifyPage from './pages/OtpVerifyPage';
import ProfilePage from './pages/ProfilePage';
import MapPage from './pages/MapPage';
import RidePage from './pages/RidePage';
import DriverPage from './pages/DriverPage';
import DriverLoginPage from './pages/DriverLoginPage';
import DriverRegisterPage from './pages/DriverRegisterPage';
import NotFoundPage from './pages/NotFoundPage';

const AppLayout: React.FC = () => {
  const location = useLocation();
  const isMapPage = location.pathname === '/map';

  return (
    <div className={`min-h-screen flex flex-col bg-cream-100 text-forest-900 selection:bg-sage-500 selection:text-white`}>
      <Navbar />
      <main className="flex-1">
        <Routes>
          {/* Public Passenger & Driver Auth Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/driver/login" element={<DriverLoginPage />} />
          <Route path="/driver/register" element={<DriverRegisterPage />} />
          <Route path="/verify-otp" element={<OtpVerifyPage />} />

          {/* Ride Booking (Passenger View) */}
          <Route path="/ride" element={<RidePage />} />

          {/* Protected Driver Console (Drivers Only) */}
          <Route
            path="/driver"
            element={
              <ProtectedRoute allowedRoles={['DRIVER']} redirectTo="/driver/login">
                <DriverPage />
              </ProtectedRoute>
            }
          />

          {/* Protected Passenger Routes */}
          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={['PASSENGER', 'DRIVER']}>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/map"
            element={
              <ProtectedRoute allowedRoles={['PASSENGER']} redirectTo="/login">
                <MapPage />
              </ProtectedRoute>
            }
          />

          {/* 404 Route */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      {!isMapPage && <Footer />}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppLayout />
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
