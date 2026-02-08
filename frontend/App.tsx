import { NavigationContainer } from "@react-navigation/native";
import AuthStack from "./src/navigation/AuthStack";
//loads authentication nav flow when the app opens
export default function App(){
  return(
    <NavigationContainer>
      <AuthStack/>
    </NavigationContainer>
  )
}