import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';

export interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  redirectTo?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles = ['PASSENGER', 'DRIVER'],
  redirectTo = '/login',
}) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-3 border-forest-900 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-warmbrown-500 font-medium">Verifying session...</p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    // Redirect to the matching portal login (passenger vs driver)
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  // Check role authorization
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    const allowedText = allowedRoles.join(' / ');
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-cream-50 rounded-2xl border border-cherry-600/30 text-center space-y-3">
        <h3 className="font-serif text-2xl font-bold text-cherry-600">Access Restricted</h3>
        <p className="text-xs text-warmbrown-500">
          This area is only for {allowedText} accounts. Your account role ({user.role}) does not have permission to access this view.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};

export default ProtectedRoute;
