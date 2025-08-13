// File: /pages/help.tsx
// ============================================================================
// Help Page
// ============================================================================

import React from 'react';
import { HelpCircle, Book, MessageCircle, Mail } from 'lucide-react';

export default function HelpPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Help & Support</h1>
        <p className="text-gray-600 mt-2">Get help with ResearchMateAI</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg border border-gray-200">
          <Book className="w-8 h-8 text-blue-600 mb-4" />
          <h3 className="font-semibold text-gray-900 mb-2">Documentation</h3>
          <p className="text-gray-600 mb-4">Browse our comprehensive guides and tutorials</p>
          <button className="text-blue-600 hover:text-blue-700 font-medium">
            View Documentation →
          </button>
        </div>

        <div className="bg-white p-6 rounded-lg border border-gray-200">
          <MessageCircle className="w-8 h-8 text-green-600 mb-4" />
          <h3 className="font-semibold text-gray-900 mb-2">Live Chat</h3>
          <p className="text-gray-600 mb-4">Chat with our support team in real-time</p>
          <button className="text-blue-600 hover:text-blue-700 font-medium">
            Start Chat →
          </button>
        </div>

        <div className="bg-white p-6 rounded-lg border border-gray-200">
          <Mail className="w-8 h-8 text-purple-600 mb-4" />
          <h3 className="font-semibold text-gray-900 mb-2">Email Support</h3>
          <p className="text-gray-600 mb-4">Send us an email and we'll respond within 24 hours</p>
          <button className="text-blue-600 hover:text-blue-700 font-medium">
            Send Email →
          </button>
        </div>

        <div className="bg-white p-6 rounded-lg border border-gray-200">
          <HelpCircle className="w-8 h-8 text-orange-600 mb-4" />
          <h3 className="font-semibold text-gray-900 mb-2">FAQs</h3>
          <p className="text-gray-600 mb-4">Find answers to frequently asked questions</p>
          <button className="text-blue-600 hover:text-blue-700 font-medium">
            View FAQs →
          </button>
        </div>
      </div>
    </div>
  );
}