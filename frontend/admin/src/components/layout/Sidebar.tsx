import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Truck,
  MapPin,
  LogOut,
  ShieldCheck,
  AlertTriangle,
  Navigation,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const Sidebar: React.FC<{ onNavigate?: () => void }> = ({ onNavigate }) => {
  const { user, logout } = useAuth();

  const navItems = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/rides', label: 'Live Trips & Rides', icon: Navigation },
    { to: '/drivers', label: 'Driver Verification', icon: Users },
    { to: '/vehicles', label: 'Vehicle Authorizations', icon: Truck },
    { to: '/users', label: 'Users & Accounts', icon: UserCheck },
    { to: '/towns', label: 'Towns & Corridors', icon: MapPin },
    { to: '/reports', label: 'Incident Reports', icon: AlertTriangle },
  ];

  return (
    <aside className="w-64 bg-forest-950 text-cream-100 p-6 flex flex-col justify-between border-r border-forest-900 min-h-screen shrink-0">
      <div className="space-y-8">
        {/* Brand Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-serif text-2xl font-bold tracking-tight text-cream-100 block">
              RideNearby
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-cherry-600 text-cream-50 uppercase">
              Admin
            </span>
          </div>
          <span className="text-[11px] uppercase font-semibold text-sage-400 tracking-wider block">
            Direct Transit Control
          </span>
        </div>

        {/* Navigation */}
        <nav className="space-y-1.5 text-sm font-medium">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-colors ${
                    isActive
                      ? 'bg-forest-900 text-cream-100 shadow-sm border border-forest-800'
                      : 'text-cream-200/70 hover:text-cream-100 hover:bg-forest-900/40'
                  }`
                }
              >
                <Icon className="w-4 h-4 text-sage-400 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* User Session & Sign Out */}
      <div className="space-y-3 pt-4 border-t border-forest-900/80">
        {user && (
          <div className="p-3 rounded-xl bg-forest-900/60 border border-forest-900 space-y-1 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-cream-100">
              <ShieldCheck className="w-3.5 h-3.5 text-sage-400" />
              <span className="truncate">{user.name}</span>
            </div>
            <p className="text-[10px] text-cream-200/60 font-mono truncate">
              {user.email || user.phoneNumber || user.username || 'Administrator'}
            </p>
          </div>
        )}

        <button
          onClick={logout}
          className="w-full flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-cherry-500 hover:text-cherry-400 hover:bg-cherry-500/10 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;

