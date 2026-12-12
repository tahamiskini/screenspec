import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/**
 * The "Shadcn login" screen from Screen Builder (shadcn new-york-v4-023e3242).
 * Layout single-column: header, main. Events, data and routing are left to connect.
 */
export function ShadcnLoginScreen() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateAreas: '"header" "main"',
        gridTemplateColumns: 'minmax(0, 1fr)',
      }}
    >
      <header style={{ gridArea: 'header' }} />
      <main style={{ gridArea: 'main' }}>
        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
          </CardHeader>
          <CardContent>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="you@example.com" />
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" />
          </CardContent>
          <CardFooter>
            <Button>Sign in</Button>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}
