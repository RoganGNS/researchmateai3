import React from 'react';
import { FileText, FileSearch, ExternalLink } from 'lucide-react';
import { AnalysisData } from '../../pages/upload';

interface AnalysisResultProps {
  analysis: AnalysisData;
  pdfUrl: string | null;
}

const AnalysisResult: React.FC<AnalysisResultProps> = ({ analysis, pdfUrl }) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left Column - AI Analysis */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center">
          <FileSearch className="h-5 w-5 mr-2 text-indigo-600" />
          AI Analysis Summary
        </h2>

        <div className="space-y-6">
          {/* Research Question */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-2">
              Research Question
            </h3>
            <p className="text-gray-600 leading-relaxed">  
              {analysis.research_question}
            </p>
          </div>

          {/* Methods */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-2">
              Methods
            </h3>
            <p className="text-gray-600 leading-relaxed">
              {analysis.methods}
            </p>
          </div>

          {/* Findings */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-2">
              Findings
            </h3>
            <p className="text-gray-600 leading-relaxed">
              {analysis.findings}
            </p>
          </div>

          {/* Keywords */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-3">
              Keywords
            </h3>
            <div className="flex flex-wrap gap-2">
              {analysis.keywords.map((keyword, index) => (
                <span
                  key={index}
                  className="rounded-full bg-indigo-100 text-indigo-800 px-3 py-1 text-sm 
                           font-medium hover:bg-indigo-200 transition-colors"
                >
                  {keyword}
                </span>
              ))}
            </div>
          </div>

          {/* Sources */}
          <div>
            <h3 className="text-lg font-semibold text-gray-800 mb-3">
              Sources
            </h3>
            <div className="space-y-3">
              {analysis.sources.map((source, index) => (
                <div
                  key={index}
                  className="p-3 bg-gray-50 rounded border border-gray-200 
                           hover:shadow-md transition-shadow duration-200"
                >
                  <span className="text-indigo-600 font-bold">
                    Page {source.page}
                  </span>
                  <p className="text-gray-700 mt-1">
                    {source.snippet}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column - PDF Preview Placeholder */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center">
          <FileText className="h-5 w-5 mr-2 text-gray-600" />
          Document Preview
        </h2>

        <div className="h-[600px] bg-gray-100 rounded-lg flex flex-col items-center 
                      justify-center p-8 border-2 border-dashed border-gray-300">
          {/* Document SVG Icon */}
          <svg
            className="w-24 h-24 text-gray-400 mb-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M14 2v6h6"
            />
          </svg>
          
          <p className="text-gray-600 text-center mb-6">
            PDF preview coming soon
          </p>
          
          {pdfUrl && (
            <button
              onClick={() => window.open(pdfUrl, '_blank')}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg 
                       hover:bg-indigo-700 transition-colors duration-200 
                       flex items-center shadow-sm hover:shadow-md"
            >
              Open PDF in New Tab
              <ExternalLink className="h-4 w-4 ml-2" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default AnalysisResult;