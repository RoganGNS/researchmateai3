// File: /scripts/generate-supabase-types.js
// Script to generate TypeScript types from Supabase

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config({ path: '.env.local' });

const PROJECT_ID = 'zjpjyswkmhuwebovdyhd';
const OUTPUT_PATH = path.join(__dirname, '..', 'types', 'supabase.ts');

console.log('🔄 Generating Supabase types...');

try {
  // Method 1: Try using Supabase CLI
  try {
    execSync(
      `npx supabase gen types typescript --project-id ${PROJECT_ID} > ${OUTPUT_PATH}`,
      { stdio: 'inherit' }
    );
    console.log('✅ Types generated successfully using Supabase CLI');
  } catch (cliError) {
    console.log('⚠️  Supabase CLI method failed, trying alternative method...');
    
    // Method 2: Use the template if CLI fails
    const templatePath = path.join(__dirname, 'supabase-types-template.ts');
    if (fs.existsSync(templatePath)) {
      fs.copyFileSync(templatePath, OUTPUT_PATH);
      console.log('✅ Types copied from template');
    } else {
      console.error('❌ No template file found');
      process.exit(1);
    }
  }

  // Verify the output file exists and is not empty
  if (fs.existsSync(OUTPUT_PATH)) {
    const fileSize = fs.statSync(OUTPUT_PATH).size;
    if (fileSize > 0) {
      console.log(`✅ Types file created at: ${OUTPUT_PATH} (${fileSize} bytes)`);
    } else {
      console.error('❌ Types file is empty');
      process.exit(1);
    }
  } else {
    console.error('❌ Types file was not created');
    process.exit(1);
  }

} catch (error) {
  console.error('❌ Error generating types:', error.message);
  process.exit(1);
}

console.log('🎉 Type generation complete!');