import { LIMITS, SITE } from '../../shared/garden'
import { SUPPORT_URL } from '../config'
import { Paper } from './bits'

export function Help({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Paper open={open} onClose={onClose} label="How it works" class="help">
      <p>You make a garden and share its link. Friends paint an egg, write you a note and hide it. On Easter you go and find them all.</p>
      <h3>Who can read the notes?</h3>
      <p>Only the person whose garden it is, and only once the hunt opens. Until then all they can see is how many eggs there are. Nobody else ever sees who sent an egg.</p>
      <h3>Can I change my garden later?</h3>
      <p>Yes, as often as you like, with “Edit garden” on its page. The eggs in it stay safe. If one was sitting in something you take away, it moves close by.</p>
      <h3>What are the codes for?</h3>
      <p>
        They’re another way to invite people, besides the link. Anyone who has both your tree code and your access code can visit your garden. They can never
        read your notes with them. In Options you can choose to let in only people with the codes.
      </p>
      <h3>How many eggs can I hide?</h3>
      <p>
        Up to {LIMITS.each} in each friend’s garden, so nobody can flood it. A garden holds {LIMITS.eggs} in all.
      </p>
      <h3>When does the hunt open?</h3>
      <p>At midnight, as the day you picked begins where you live: March 28, 2027 for Easter, or May 2, 2027 for Orthodox Easter.</p>
      <h3>What if I lose my private link?</h3>
      <p>
        The browser you made your garden in remembers you. The private link is for getting in from another phone, or after that browser’s data has been
        cleared. We can’t send you a new one, so keep it somewhere safe. You’ll find it under “Codes”.
      </p>
      <h3>How do I put it on Instagram?</h3>
      <p>
        On your garden’s page, tap “Share to my story”. You get a picture to post and your link to paste into a Link sticker. Nothing is posted for you.
      </p>
      <h3>Do I need an account?</h3>
      <p>No. There’s nothing to sign up for, and no ads or tracking.</p>
      <h3>How long does a garden last?</h3>
      <p>Each garden and all its notes are deleted {LIMITS.keepDays} days after its hunt opens. You can delete yours sooner.</p>
      <h3>What if someone writes something unkind?</h3>
      <p>Choose “Remove this egg” under the note and it’s deleted for good. You can also stop new eggs whenever you like.</p>
      {SUPPORT_URL && (
        <p>
          <a href={SUPPORT_URL} target="_blank" rel="noreferrer">
            Support {SITE}
          </a>
        </p>
      )}
    </Paper>
  )
}
