# Release signing — সেবা বাজার (allsheba.com)

`allsheba-release.p12` is the **release keystore** used by GitHub Actions to sign
the APK that is published on every push / tag. Keeping it in the repository lets
the workflow sign builds with no extra secrets to configure.

| | |
|---|---|
| Keystore file | `allsheba-release.p12` (PKCS#12) |
| Store password | `allsheba2026` |
| Key alias | `allsheba` |
| Key password | `allsheba2026` |
| Valid until | 2054-05-06 |

Override any of these on the command line when building locally:

```bash
./gradlew assembleRelease \
  -PALLSHEBA_STORE_FILE=/path/to/your.p12 \
  -PALLSHEBA_STORE_PASSWORD=… \
  -PALLSHEBA_KEY_ALIAS=… \
  -PALLSHEBA_KEY_PASSWORD=…
```

## ⚠️ Important

- **Anyone with this file and password can sign an APK that Android will accept
  as an update to the installed app.** If you plan to publish on Google Play,
  generate a fresh keystore that stays private (Play App Signing / EAS / a
  password manager) and remove this one from the repo — then add the four values
  above as GitHub Actions secrets.
- Android identifies an app by `applicationId` (`com.allsheba.app`) **and** the
  signing key. To keep updating the same installed app on phones, always sign
  with the same keystore.
- Never commit a real production keystore to a public repository.
