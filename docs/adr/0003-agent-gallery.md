# Agent-operated gallery

The public repository is the editorial record. Anyone can read branches and PRs before merge. The ignored Inbox holds private inputs and Context Notes. The agent inspects each Photograph, prepares a private proposal, shows a private preview and asks once for publication approval tied to that exact revision. A digest detects accidental drift. Authentication of the human decision belongs to the chat operator.

Keep existing local media and Series URLs. New YAML references a content-addressed, auto-oriented, lossless PNG master in a separate private bucket. Originals stay with their owner. Strip embedded metadata and allow only reviewed editorial and technical fields through. The tradeoff is extra storage and a trusted hydration step. Public branches never need access to masters for automated checks. Use synthetic stand-ins for PR builds and verified masters for real previews and releases.

Stage masters before publishing references. Deploy only after verifying the complete derivative set. Keep older keys and versions for rollback. The Worker handles public display only. Native attachment transfer and repository commands are sufficient without a new upload service.

A connector request cannot carry an ordinary full-resolution lossless PNG. Store large masters as ordered content-addressed parts with one canonical private manifest per full digest. Commit the manifest only after verifying every part by read-back. Local and protected builds use the same reader and verify the reconstructed digest. Keep single-object compatibility. Serialize writers and check the account-wide R2 budget before uploading. Retries reuse verified objects and never expire masters automatically.
