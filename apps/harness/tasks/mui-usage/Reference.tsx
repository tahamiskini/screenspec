import { Alert, Box, Button, Card, CardContent, Stack, Typography } from '@mui/material';

/** Requests per day, with the height of the bar in px: the busiest day is 160px. */
const DAYS = [
  { day: 'Mon', height: 86 },
  { day: 'Tue', height: 121 },
  { day: 'Wed', height: 109 },
  { day: 'Thu', height: 160 },
  { day: 'Fri', height: 137 },
  { day: 'Sat', height: 47 },
  { day: 'Sun', height: 59 },
];

/** The saved screen plus its bar chart, which Screen Builder can't draw. The Figma frame is drawn from this. */
export function Screen() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateAreas: '"header" "main"',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 12,
      }}
    >
      <header
        style={{
          gridArea: 'header',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      >
        <Typography variant="h4">Usage</Typography>
      </header>
      <main
        style={{
          gridArea: 'main',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: 16,
        }}
      >
        <Typography color="textSecondary" variant="body1">
          What your workspace used in the last 7 days.
        </Typography>
        <Stack spacing={2} direction="row">
          <div style={{ flex: '1 1 0', minWidth: 0, display: 'grid' }}>
            <Card variant="outlined">
              <CardContent>
                <Typography color="textSecondary" variant="body2">
                  Requests
                </Typography>
                <Typography variant="h4">184</Typography>
                <Typography color="textSecondary" variant="body2">
                  12 more than last week
                </Typography>
              </CardContent>
            </Card>
          </div>
          <div style={{ flex: '1 1 0', minWidth: 0, display: 'grid' }}>
            <Card variant="outlined">
              <CardContent>
                <Typography color="textSecondary" variant="body2">
                  Busiest day
                </Typography>
                <Typography variant="h4">Thursday</Typography>
                <Typography color="textSecondary" variant="body2">
                  41 requests
                </Typography>
              </CardContent>
            </Card>
          </div>
        </Stack>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h6">Requests per day</Typography>
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 2, mt: 2 }}>
              {DAYS.map(({ day, height }) => (
                <Box key={day} sx={{ flex: '1 1 0' }}>
                  <Box
                    sx={{
                      height,
                      borderRadius: '4px 4px 0 0',
                      bgcolor: day === 'Thu' ? 'primary.main' : 'primary.light',
                    }}
                  />
                  <Typography
                    variant="caption"
                    color="textSecondary"
                    sx={{ display: 'block', mt: 0.5, textAlign: 'center' }}
                  >
                    {day}
                  </Typography>
                </Box>
              ))}
            </Box>
          </CardContent>
        </Card>
        <Alert severity="warning">You have used 92% of your monthly plan.</Alert>
        <Stack spacing={1} direction="row">
          <Button variant="contained">Upgrade plan</Button>
          <Button variant="outlined">Download report</Button>
        </Stack>
      </main>
    </div>
  );
}
