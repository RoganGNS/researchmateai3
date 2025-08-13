// File: /components/layout/Header.tsx
// ============================================================================
// Enterprise Application Header Component
// ============================================================================

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/router';
import { Search, Bell, User, Settings, LogOut, ChevronDown, Shield, Activity } from 'lucide-react';
import { useAuth } from '@/providers/SupabaseAuthProvider';
import { showToast } from '@/utils/toastManager';
import { logger } from '@/lib/utils/logger';

/**
 * Enterprise-grade application header with user menu and global actions
 */
const Header: React.FC = () => {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [notifications, setNotifications] = useState<number>(0);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSignOut = async () => {
    try {
      await signOut();
      router.push('/login');
      showToast.success('Signed out successfully');
      
      // Log for audit trail
      logger.info('User signed out', {
        userId: user?.id,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Sign out failed', { error, userId: user?.id });
      showToast.error('Failed to sign out. Please try again.');
    }
  };

  const userEmail = user?.email || 'User';
  const userInitial = userEmail[0].toUpperCase();
  const isAdmin = user?.app_metadata?.role === 'admin';

  return (
    <header className="bg-white border-b border-gray-200 px-6 py-4">
      <div className="flex items-center justify-between">
        {/* Search Bar */}
        <div className="flex-1 max-w-2xl">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search your research..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg 
                       focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                       transition-all duration-200"
              aria-label="Search"
            />
          </div>
        </div>

        {/* Right Section */}
        <div className="flex items-center gap-4 ml-6">
          {/* System Status Indicator */}
          <div className="flex items-center gap-2 px-3 py-1 bg-green-50 border border-green-200 rounded-full">
            <Activity className="w-4 h-4 text-green-600" />
            <span className="text-xs font-medium text-green-700">System Operational</span>
          </div>

          {/* Notifications */}
          <button 
            className="relative p-2 text-gray-600 hover:text-gray-900 transition-colors"
            aria-label="Notifications"
            aria-describedby="notifications-count"
          >
            <Bell className="w-5 h-5" />
            {notifications > 0 && (
              <>
                <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full"></span>
                <span id="notifications-count" className="sr-only">
                  {notifications} unread notifications
                </span>
              </>
            )}
          </button>

          {/* User Menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-100 transition-colors"
              aria-label="User menu"
              aria-expanded={showUserMenu}
              aria-haspopup="true"
            >
              <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white font-medium">
                {userInitial}
              </div>
              {isAdmin && (
                <span className="relative group">
                  <Shield className="w-4 h-4 text-yellow-600" aria-label="Admin user" />
                  <span className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 text-xs text-white bg-gray-900 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap">
                    Administrator
                  </span>
                </span>
              )}
              <ChevronDown 
                className={`w-4 h-4 text-gray-600 transition-transform ${
                  showUserMenu ? 'rotate-180' : ''
                }`} 
              />
            </button>

            {/* Dropdown Menu */}
            {showUserMenu && (
              <div 
                className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-50"
                role="menu"
                aria-orientation="vertical"
              >
                {/* User Info */}
                <div className="px-4 py-3 border-b border-gray-200">
                  <p className="text-sm font-medium text-gray-900">{userEmail}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    User ID: {user?.id?.substring(0, 8)}...
                  </p>
                  {isAdmin && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 mt-2 bg-yellow-100 text-yellow-800 text-xs font-medium rounded-full">
                      <Shield className="w-3 h-3" />
                      Administrator
                    </span>
                  )}
                </div>
                
                {/* Menu Items */}
                <button
                  onClick={() => {
                    router.push('/settings');
                    setShowUserMenu(false);
                  }}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
                  role="menuitem"
                >
                  <Settings className="w-4 h-4" />
                  Settings
                </button>
                
                <button
                  onClick={() => {
                    router.push('/profile');
                    setShowUserMenu(false);
                  }}
                  className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
                  role="menuitem"
                >
                  <User className="w-4 h-4" />
                  Profile
                </button>
                
                {isAdmin && (
                  <button
                    onClick={() => {
                      router.push('/admin');
                      setShowUserMenu(false);
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center gap-2"
                    role="menuitem"
                  >
                    <Shield className="w-4 h-4" />
                    Admin Panel
                  </button>
                )}
                
                {/* Sign Out */}
                <div className="border-t border-gray-200 mt-1">
                  <button
                    onClick={handleSignOut}
                    className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                    role="menuitem"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;