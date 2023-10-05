import * as fcl from "@onflow/fcl";
import "../../flow/config";

import * as t from "@onflow/types";

export async function getUserProfile(user) {
  if (!user?.addr) {
    console.error("User address is undefined or not provided");
    return null;
  }

  console.log("query user profile from flow...");
  const result = await fcl.query({
    cadence: `
        import UserProfile from 0xDeployer
        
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
      `,
    args: (arg, t) => [arg(user?.addr, t.Address)],
  });
  return result;
}

export async function instantiate(userName, userAvatar) {
  const transactionId = await fcl
    .send([
      fcl.transaction`
          import UserProfile from 0xDeployer
          
          transaction(nickname: String, avatarUrl: String) {
              prepare(signer: AuthAccount) {
                  let profile <- UserProfile.createProfile(nickname: nickname, avatarUrl: avatarUrl)
                  signer.save(<-profile, to: /storage/UserProfile)
                  signer.link<&UserProfile.Profile>(/public/UserProfile, target: /storage/UserProfile)
              }
          }
      `,
      fcl.args([fcl.arg(userName, t.String), fcl.arg(userAvatar, t.String)]),
      fcl.proposer(fcl.authz),
      fcl.payer(fcl.authz),
      fcl.authorizations([fcl.authz]),
      fcl.limit(999),
    ])
    .then(fcl.decode);

  console.log("Transaction Id", transactionId);
}

export async function updateProfile(newNickname, newAvatarUrl) {
  if (!newNickname || !newAvatarUrl) {
    console.error("New nickname or avatar URL is not provided");
    return null;
  }

  const transactionId = await fcl
    .send([
      fcl.transaction`
        import UserProfile from 0xDeployer

        transaction(nickname: String, avatarUrl: String) {

            prepare(signer: AuthAccount) {
                let profileRef = signer.borrow<&UserProfile.Profile>(from: /storage/UserProfile)
                    ?? panic("Could not borrow reference to the Profile")

                profileRef.update(newNickname: nickname, newAvatarUrl: avatarUrl)
            }
        }
    `,
      fcl.args([
        fcl.arg(newNickname, t.String),
        fcl.arg(newAvatarUrl, t.String),
      ]),
      fcl.proposer(fcl.authz),
      fcl.payer(fcl.authz),
      fcl.authorizations([fcl.authz]),
      fcl.limit(999),
    ])
    .then(fcl.decode);

  return transactionId;
}
