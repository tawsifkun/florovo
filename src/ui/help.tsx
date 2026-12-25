import { t } from '../lang'
import { Paper } from './bits'

export function Help({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Paper open={open} onClose={onClose} label={t.howItWorks} class="help">
      <p>{t.helpStart}</p>
      {t.help.map(([question, answer]) => [<h3>{question}</h3>, <p>{answer}</p>])}
    </Paper>
  )
}
