// File: /pages/analytics.tsx
// ============================================================================
// Analytics Page
// ============================================================================

import React from 'react';
import { BarChart, TrendingUp, Activity, Users, FileText } from 'lucide-react';

export default function AnalyticsPage() {
  const stats = [
    { label: 'Total Projects', value: '0', icon: BarChart, color: 'blue' },
    { label: 'Papers Analyzed', value: '0', icon: FileText, color: 'green' },
    { label: 'Active Sessions', value: '1', icon: Activity, color: 'purple' },
    { label: 'Collaborators', value: '0', icon: Users, color: 'orange' },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Analytics</h1>
        <p className="text-gray-600 mt-2">Track your research progress and productivity</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="bg-white p-6 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-4">
                <Icon className={`w-8 h-8 text-${stat.color}-600`} />
                <TrendingUp className="w-4 h-4 text-green-500" />
              </div>
              <div className="text-2xl font-bold text-gray-900">{stat.value}</div>
              <div className="text-sm text-gray-600 mt-1">{stat.label}</div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-8">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Research Activity</h2>
        <div className="h-64 flex items-center justify-center text-gray-400">
          <BarChart className="w-12 h-12" />
          <span className="ml-3">Activity chart will appear here</span>
        </div>
      </div>
    </div>
  );
}