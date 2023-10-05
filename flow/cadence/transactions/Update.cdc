import UserProfile from "../contracts/UserProfile.cdc"

transaction(nickname: String, avatarUrl: String) {

    prepare(signer: AuthAccount) {
        let profileRef = signer.borrow<&UserProfile.Profile>(from: /storage/UserProfile)
            ?? panic("Could not borrow reference to the Profile")

        profileRef.update(newNickname: nickname, newAvatarUrl: avatarUrl)
    }
}
