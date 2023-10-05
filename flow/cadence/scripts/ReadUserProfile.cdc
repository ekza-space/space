import UserProfile from "../contracts/UserProfile.cdc"

pub fun main(account: Address): {String: String} {
    let profileRef = getAccount(account)
        .getCapability<&UserProfile.Profile>(/public/UserProfile)
        .borrow()
        ?? panic("Could not borrow a reference to the profile")

    return {
        "nickname": profileRef.nickname,
        "avatarUrl": profileRef.avatarUrl
    }
}
