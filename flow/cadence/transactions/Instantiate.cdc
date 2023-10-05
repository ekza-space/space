import UserProfile from "../contracts/UserProfile.cdc"

transaction(nickname: String, avatarUrl: String) {

    prepare(signer: AuthAccount) {
        let profile <- UserProfile.createProfile(nickname: nickname, avatarUrl: avatarUrl)
        signer.save(<-profile, to: /storage/UserProfile)
        signer.link<&UserProfile.Profile>(/public/UserProfile, target: /storage/UserProfile)
    }
}