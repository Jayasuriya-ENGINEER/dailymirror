---
name: "Fixed Ionicons Import Error"
description: "Resolved 'ReferenceError: Property 'Ionicons' doesn't exist' by adding missing import to CalendarScreen.js"
type: "project"
category: "important_decision"
keywords: ["Ionicons", "import", "error", "CalendarScreen", "React Native"]
usage_scenarios: ["Adding new screens that use Ionicons", "Troubleshooting missing icon errors", "Updating legacy code without proper imports"]
---

Fixed "ReferenceError: Property 'Ionicons' doesn't exist" error by adding the missing import statement to CalendarScreen.js.

**Why:** 
The CalendarScreen was using Ionicons components in its JSX without importing them, causing a runtime error when navigating to screens that referenced Ionicons.

**How to apply:**
Always ensure components are properly imported before using them. Check that all components used in JSX are imported at the top of the file. When adding new screens that use vector icons, make sure to include the appropriate import statements.