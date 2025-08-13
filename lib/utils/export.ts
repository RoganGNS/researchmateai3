// ============================================================================

import type { ComparisonNodeData } from '@/components/canvas/nodes/ComparisonNode';
import { Document, Packer, Paragraph, HeadingLevel, Table, TableRow, TableCell, TextRun, WidthType, AlignmentType } from 'docx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Export comparison data to Markdown format
 * 
 * @param data - Comparison node data
 * @param title - Optional title for the report
 * @returns Formatted markdown string
 */
export function exportToMarkdown(
  data: ComparisonNodeData, 
  title: string = 'Literature Comparison Report'
): string {
  const { commonThemes, coreDifferences, researchGaps, methodologyMatrix } = data;
  const timestamp = new Date().toISOString().split('T')[0];

  let markdown = `# ${title}\n\n`;
  markdown += `*Generated on ${timestamp}*\n\n`;
  
  if (data.comparisonId) {
    markdown += `**Report ID:** ${data.comparisonId}\n\n`;
  }

  // Common Themes
  if (commonThemes.length > 0) {
    markdown += `## Common Themes\n\n`;
    markdown += `The following themes were identified across all compared documents:\n\n`;
    commonThemes.forEach(theme => {
      markdown += `- ${theme}\n`;
    });
    markdown += '\n';
  }

  // Core Differences
  if (coreDifferences.length > 0) {
    markdown += `## Core Differences\n\n`;
    markdown += `Key differences in approach, findings, or conclusions:\n\n`;
    coreDifferences.forEach(difference => {
      markdown += `- ${difference}\n`;
    });
    markdown += '\n';
  }

  // Research Gaps
  if (researchGaps.length > 0) {
    markdown += `## Research Gaps\n\n`;
    markdown += `Potential areas for future research identified through this comparison:\n\n`;
    researchGaps.forEach(gap => {
      markdown += `- ${gap}\n`;
    });
    markdown += '\n';
  }

  // Methodology Matrix
  if (methodologyMatrix.length > 0) {
    markdown += `## Methodology Matrix\n\n`;
    markdown += `| Document | Methodology | Sample Size | Key Variables |\n`;
    markdown += `|----------|-------------|-------------|---------------|\n`;
    methodologyMatrix.forEach(row => {
      // Escape pipe characters in cell content
      const escapeCell = (text: string) => text.replace(/\|/g, '\\|');
      markdown += `| ${escapeCell(row.documentTitle)} | ${escapeCell(row.methodology)} | ${escapeCell(row.sampleSize)} | ${escapeCell(row.keyVariables)} |\n`;
    });
    markdown += '\n';
  }

  // Footer
  markdown += `---\n\n`;
  markdown += `*This report was generated automatically by the AI Literature Comparison tool.*\n`;

  return markdown;
}

/**
 * Export comparison data to JSON format
 * 
 * @param data - Comparison node data
 * @returns Formatted JSON string
 */
export function exportToJSON(data: ComparisonNodeData): string {
  const exportData = {
    metadata: {
      exportDate: new Date().toISOString(),
      version: '1.0',
      comparisonId: data.comparisonId || null,
      createdAt: data.createdAt || null,
    },
    comparison: {
      commonThemes: data.commonThemes,
      coreDifferences: data.coreDifferences,
      researchGaps: data.researchGaps,
      methodologyMatrix: data.methodologyMatrix,
    },
  };

  return JSON.stringify(exportData, null, 2);
}

/**
 * Export comparison data to Word (.docx) format
 * 
 * @param data - Comparison node data
 * @param title - Report title
 * @returns Promise resolving to a Blob
 */
export async function exportToDocx(
  data: ComparisonNodeData,
  title: string = 'Literature Comparison Report'
): Promise<Blob> {
  const { commonThemes, coreDifferences, researchGaps, methodologyMatrix } = data;
  const timestamp = new Date().toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });

  // Helper function to truncate text for table cells
  const truncateText = (text: string, maxLength: number = 200): string => {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + '...';
  };

  const doc = new Document({
    sections: [{
      properties: {},
      children: [
        // Title
        new Paragraph({
          text: title,
          heading: HeadingLevel.TITLE,
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 },
        }),

        // Metadata
        new Paragraph({
          children: [
            new TextRun({
              text: `Generated on ${timestamp}`,
              italics: true,
              size: 22,
            }),
          ],
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 },
        }),

        // Report ID
        ...(data.comparisonId ? [
          new Paragraph({
            children: [
              new TextRun({
                text: 'Report ID: ',
                bold: true,
              }),
              new TextRun({
                text: data.comparisonId,
              }),
            ],
            spacing: { after: 400 },
          }),
        ] : []),

        // Common Themes Section
        ...(commonThemes.length > 0 ? [
          new Paragraph({
            text: 'Common Themes',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            text: 'The following themes were identified across all compared documents:',
            spacing: { after: 200 },
          }),
          ...commonThemes.map(theme => 
            new Paragraph({
              text: `• ${theme}`,
              bullet: { level: 0 },
              spacing: { before: 100 },
            })
          ),
        ] : []),

        // Core Differences Section
        ...(coreDifferences.length > 0 ? [
          new Paragraph({
            text: 'Core Differences',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            text: 'Key differences in approach, findings, or conclusions:',
            spacing: { after: 200 },
          }),
          ...coreDifferences.map(difference => 
            new Paragraph({
              text: `• ${difference}`,
              bullet: { level: 0 },
              spacing: { before: 100 },
            })
          ),
        ] : []),

        // Research Gaps Section
        ...(researchGaps.length > 0 ? [
          new Paragraph({
            text: 'Research Gaps',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 400, after: 200 },
          }),
          new Paragraph({
            text: 'Potential areas for future research identified through this comparison:',
            spacing: { after: 200 },
          }),
          ...researchGaps.map(gap => 
            new Paragraph({
              text: `• ${gap}`,
              bullet: { level: 0 },
              spacing: { before: 100 },
            })
          ),
        ] : []),

        // Methodology Matrix Section with maxWidth optimization
        ...(methodologyMatrix.length > 0 ? [
          new Paragraph({
            text: 'Methodology Matrix',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 400, after: 200 },
          }),
          new Table({
            width: {
              size: 100,
              type: WidthType.PERCENTAGE,
            },
            rows: [
              // Header row
              new TableRow({
                tableHeader: true,
                children: [
                  new TableCell({
                    children: [
                      new Paragraph({ 
                        children: [new TextRun({ text: 'Document', bold: true })]
                      })
                    ],
                    width: { size: 2500, type: WidthType.DXA }, // Fixed width in twips
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ 
                        children: [new TextRun({ text: 'Methodology', bold: true })]
                      })
                    ],
                    width: { size: 2500, type: WidthType.DXA },
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ 
                        children: [new TextRun({ text: 'Sample Size', bold: true })]
                      })
                    ],
                    width: { size: 1800, type: WidthType.DXA },
                  }),
                  new TableCell({
                    children: [
                      new Paragraph({ 
                        children: [new TextRun({ text: 'Key Variables', bold: true })]
                      })
                    ],
                    width: { size: 2700, type: WidthType.DXA },
                  }),
                ],
              }),
              // Data rows with text truncation for extreme cases
              ...methodologyMatrix.map(row => 
                new TableRow({
                  children: [
                    new TableCell({
                      children: [new Paragraph({ text: truncateText(row.documentTitle, 100) })],
                      width: { size: 2500, type: WidthType.DXA },
                    }),
                    new TableCell({
                      children: [new Paragraph({ text: truncateText(row.methodology, 150) })],
                      width: { size: 2500, type: WidthType.DXA },
                    }),
                    new TableCell({
                      children: [new Paragraph({ text: truncateText(row.sampleSize, 50) })],
                      width: { size: 1800, type: WidthType.DXA },
                    }),
                    new TableCell({
                      children: [new Paragraph({ text: truncateText(row.keyVariables, 150) })],
                      width: { size: 2700, type: WidthType.DXA },
                    }),
                  ],
                })
              ),
            ],
          }),
        ] : []),

        // Footer
        new Paragraph({
          text: '_______________',
          spacing: { before: 600 },
        }),
        new Paragraph({
          children: [
            new TextRun({
              text: 'This report was generated automatically by the AI Literature Comparison tool.',
              italics: true,
              size: 20,
            }),
          ],
          spacing: { before: 200 },
        }),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  return blob;
}

/**
 * Export comparison data to PDF format
 * 
 * @param data - Comparison node data
 * @param title - Report title
 * @returns Promise resolving to a Blob
 */
export async function exportToPdf(
  data: ComparisonNodeData,
  title: string = 'Literature Comparison Report'
): Promise<Blob> {
  const { commonThemes, coreDifferences, researchGaps, methodologyMatrix } = data;
  const timestamp = new Date().toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });

  // Helper function to truncate text for table cells
  const truncateText = (text: string, maxLength: number = 50): string => {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + '...';
  };

  // Create new PDF document
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Set fonts
  doc.setFont('helvetica', 'normal');
  
  // Page dimensions
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const contentWidth = pageWidth - (margin * 2);
  let currentY = margin;

  // Helper function to add text with word wrapping
  const addText = (text: string, fontSize: number = 11, isBold: boolean = false) => {
    doc.setFontSize(fontSize);
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    const lines = doc.splitTextToSize(text, contentWidth);
    
    // Check if we need a new page
    if (currentY + (lines.length * fontSize * 0.352778) > pageHeight - margin) {
      doc.addPage();
      currentY = margin;
    }
    
    doc.text(lines, margin, currentY);
    currentY += lines.length * fontSize * 0.352778 + 2;
  };

  // Title
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text(title, pageWidth / 2, currentY, { align: 'center' });
  currentY += 15;

  // Metadata
  addText(`Generated on ${timestamp}`, 10, false);
  if (data.comparisonId) {
    addText(`Report ID: ${data.comparisonId}`, 10, false);
  }
  currentY += 10;

  // Common Themes
  if (commonThemes.length > 0) {
    addText('Common Themes', 16, true);
    currentY += 2;
    addText('The following themes were identified across all compared documents:', 11, false);
    currentY += 2;
    commonThemes.forEach(theme => {
      addText(`• ${theme}`, 11, false);
    });
    currentY += 5;
  }

  // Core Differences
  if (coreDifferences.length > 0) {
    addText('Core Differences', 16, true);
    currentY += 2;
    addText('Key differences in approach, findings, or conclusions:', 11, false);
    currentY += 2;
    coreDifferences.forEach(difference => {
      addText(`• ${difference}`, 11, false);
    });
    currentY += 5;
  }

  // Research Gaps
  if (researchGaps.length > 0) {
    addText('Research Gaps', 16, true);
    currentY += 2;
    addText('Potential areas for future research identified through this comparison:', 11, false);
    currentY += 2;
    researchGaps.forEach(gap => {
      addText(`• ${gap}`, 11, false);
    });
    currentY += 5;
  }

  // Methodology Matrix
  if (methodologyMatrix.length > 0) {
    // Check if we need a new page for the table
    if (currentY > pageHeight - 100) {
      doc.addPage();
      currentY = margin;
    }

    addText('Methodology Matrix', 16, true);
    currentY += 5;

    // Prepare table data with truncation for extreme cases
    const headers = [['Document', 'Methodology', 'Sample Size', 'Key Variables']];
    const rows = methodologyMatrix.map(row => [
      truncateText(row.documentTitle, 30),
      truncateText(row.methodology, 40),
      truncateText(row.sampleSize, 20),
      truncateText(row.keyVariables, 40),
    ]);

    // Add table using autoTable with cell overflow handling
    (doc as any).autoTable({
      head: headers,
      body: rows,
      startY: currentY,
      margin: { left: margin, right: margin },
      styles: {
        fontSize: 10,
        cellPadding: 3,
        overflow: 'linebreak', // Handle overflow with line breaks
        cellWidth: 'wrap', // Wrap content to prevent overflow
      },
      headStyles: {
        fillColor: [66, 66, 66],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [245, 245, 245],
      },
      columnStyles: {
        0: { cellWidth: 45 }, // Document column
        1: { cellWidth: 55 }, // Methodology column
        2: { cellWidth: 30 }, // Sample Size column
        3: { cellWidth: 50 }, // Key Variables column
      },
      // Handle page breaks
      didDrawPage: function(data: any) {
        // Update currentY after page break
        currentY = data.cursor.y;
      },
      // Prevent widows/orphans
      rowPageBreak: 'avoid',
    });

    currentY = (doc as any).lastAutoTable.finalY + 10;
  }

  // Footer
  currentY = Math.max(currentY, pageHeight - 30);
  doc.setDrawColor(150);
  doc.line(margin, currentY, pageWidth - margin, currentY);
  currentY += 5;
  addText('This report was generated automatically by the AI Literature Comparison tool.', 9, false);

  // Generate blob
  const pdfBlob = doc.output('blob');
  return pdfBlob;
}

/**
 * Export comparison data to CSV format
 * 
 * @param data - Comparison node data
 * @returns CSV string
 */
export function exportToCSV(data: ComparisonNodeData): string {
  const { methodologyMatrix } = data;
  
  if (methodologyMatrix.length === 0) {
    return 'No methodology data available';
  }

  // CSV header
  let csv = 'Document Title,Methodology,Sample Size,Key Variables\n';

  // CSV rows
  methodologyMatrix.forEach(row => {
    // Escape quotes and wrap fields containing commas
    const escapeCSV = (text: string) => {
      if (text.includes(',') || text.includes('"') || text.includes('\n')) {
        return `"${text.replace(/"/g, '""')}"`;
      }
      return text;
    };

    csv += `${escapeCSV(row.documentTitle)},${escapeCSV(row.methodology)},${escapeCSV(row.sampleSize)},${escapeCSV(row.keyVariables)}\n`;
  });

  return csv;
}

/**
 * Trigger download of a file in the browser
 * 
 * @param content - File content (string or Blob)
 * @param filename - Name of the file
 * @param mimeType - MIME type of the file
 */
export function downloadFile(
  content: string | Blob, 
  filename: string, 
  mimeType: string = 'text/plain'
): void {
  try {
    let blob: Blob;
    
    // Handle both string and Blob content
    if (content instanceof Blob) {
      blob = content;
    } else {
      // Create blob with BOM for better Excel compatibility (CSV files)
      const BOM = mimeType === 'text/csv' ? '\ufeff' : '';
      blob = new Blob([BOM + content], { type: mimeType });
    }
    
    // Create download link
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    
    // Set attributes for better browser compatibility
    link.style.display = 'none';
    link.setAttribute('download', filename);
    
    // Append to body, click, and remove
    document.body.appendChild(link);
    link.click();
    
    // Cleanup
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);
    
  } catch (error) {
    console.error('Download failed:', error);
    // Fallback for string content: open in new window
    if (typeof content === 'string') {
      const dataUrl = `data:${mimeType};charset=utf-8,${encodeURIComponent(content)}`;
      window.open(dataUrl, '_blank');
    } else {
      throw error;
    }
  }
}

/**
 * Export comparison data in multiple formats as a zip file
 * Note: This requires a zip library like JSZip to be installed
 * 
 * @param data - Comparison node data
 * @param title - Report title
 */
export async function exportAllFormats(
  data: ComparisonNodeData,
  title: string = 'Literature Comparison Report'
): Promise<void> {
  // This is a placeholder for future implementation
  // Would require JSZip or similar library
  console.warn('Multi-format export not yet implemented. Please export individual formats.');
  
  // For now, just export markdown as the default
  const markdown = exportToMarkdown(data, title);
  downloadFile(markdown, `${title.toLowerCase().replace(/\s+/g, '-')}.md`, 'text/markdown');
}

/**
 * Generate a filename based on the report title and current timestamp
 * 
 * @param title - Report title
 * @param extension - File extension
 * @returns Sanitized filename
 */
export function generateFilename(title: string, extension: string): string {
  const timestamp = new Date().toISOString().split('T')[0];
  const sanitizedTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  
  return `${sanitizedTitle}-${timestamp}.${extension}`;
}

/**
 * Copy text to clipboard
 * 
 * @param text - Text to copy
 * @returns Promise that resolves when copy is complete
 */
export async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    // Modern way
    await navigator.clipboard.writeText(text);
  } else {
    // Fallback for older browsers
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    
    try {
      document.execCommand('copy');
    } catch (error) {
      console.error('Clipboard copy failed:', error);
      throw new Error('Failed to copy to clipboard');
    } finally {
      textArea.remove();
    }
  }
}

/**
 * Format bytes to human-readable size
 * 
 * @param bytes - Number of bytes
 * @returns Formatted string
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}