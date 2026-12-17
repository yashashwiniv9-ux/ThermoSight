# FireCast / ThermoSight

FireCast is a Node.js/Express application for industrial-fire and thermal-source monitoring.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/yashashwiniv9-ux/ThermoSight)

## Render deployment

The repository includes `render.yaml` for GitHub-based deployment. In Render:

1. Open **New > Blueprint** and connect `yashashwiniv9-ux/ThermoSight`, or use the deploy button above.
2. Select the `main` branch.
3. Set `FIRMS_MAP_KEY` if NASA FIRMS live data is enabled for the deployment.
4. Set `FAST2SMS_KEY` and `EMERGENCY_DISPATCH_PHONE` if SMS dispatch is used.

The deployed service exposes `/api/health` for its health check.

## Local development

```powershell
npm ci
npm start
```
