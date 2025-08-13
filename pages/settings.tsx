// File: /pages/settings.tsx
// ============================================================================
// Settings Page
// ============================================================================

import React from 'react';
import { Settings, User, Bell, Shield, Palette, Database } from 'lucide-react';

export default function SettingsPage() {
  const settingsSections = [
    { title: 'Profile', icon: User, description: 'Manage your personal information' },
    { title: 'Notifications', icon: Bell, description: 'Configure notification preferences' },
    { title: 'Security', icon: Shield, description: 'Password and security settings' },
    { title: 'Appearance', icon: Palette, description: 'Customize the interface' },
    { title: 'Data & Storage', icon: Database, description: 'Manage your data and storage' },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600 mt-2">Manage your account and preferences</p>
      </div>

      <div className="space-y-4">
        {settingsSections.map((section) => {
          const Icon = section.icon;
          return (
            <div
              key={section.title}
              className="bg-white p-6 rounded-lg border border-gray-200 hover:shadow-md transition-shadow cursor-pointer"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                  <Icon className="w-5 h-5 text-gray-600" />
                </div>
                <div className="flex-1">
                  <h3 className="font-medium text-gray-900">{section.title}</h3>
                  <p className="text-sm text-gray-600 mt-1">{section.description}</p>
                </div>
                <Settings className="w-5 h-5 text-gray-400" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}