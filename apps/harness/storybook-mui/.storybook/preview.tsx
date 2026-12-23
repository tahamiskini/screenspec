import { CssBaseline, createTheme, ThemeProvider } from '@mui/material';
import type { Preview } from '@storybook/react-vite';

const theme = createTheme();

const preview: Preview = {
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Story />
      </ThemeProvider>
    ),
  ],
};

export default preview;
